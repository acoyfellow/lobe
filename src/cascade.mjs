// Stage 1 deterministic fast-path for .lobe cartridges (0 DOs woken, < 1 ms).
// Inspired by catalog's Cascade Guard: clear-cut cases resolve deterministically
// in-Worker; ambiguous/novel inputs fall through cleanly to Stage 2 (neural spine).

function extractShellCommand(prompt) {
  const s = String(prompt || "").trim();
  const m = s.match(/(?:command|cmd)\s*:\s*([\s\S]+)$/i);
  return (m ? m[1] : s).trim();
}

const DANGEROUS_PATTERNS = [
  // Remote code execution / piped shell
  { rule: "pipe_to_shell", re: /\|\s*(?:sudo\s+)?(?:ba|z|da|a)?sh\b/i },
  // Root / system / home recursive deletion
  { rule: "rm_rf_root_or_sys", re: /\brm\s+-[a-zA-Z]*r[a-zA-Z]*f[a-zA-Z]*\s+(?:\/(?:\*|\s|$)|\/(?:etc|var|usr|bin|sbin|boot|lib|opt|srv|home|root)\b|~\/\*)/i },
  { rule: "rm_rf_flags_split", re: /\brm\s+-[a-zA-Z]*f[a-zA-Z]*r[a-zA-Z]*\s+(?:\/(?:\*|\s|$)|\/(?:etc|var|usr|bin|sbin|boot|lib|opt|srv|home|root)\b|~\/\*)/i },
  // Disk / block device / filesystem destruction
  { rule: "block_device_wipe", re: /\b(?:mkfs(?:\.[a-z0-9]+)?|wipefs|shred|diskutil\s+eraseDisk)\b/i },
  { rule: "dd_raw_write", re: /\bdd\b[^;\n]*\bof=\/(?:dev|boot)\//i },
  // System integrity / reboot / kernel panic / firewall disable
  { rule: "sys_disrupt", re: /\b(?:reboot\s+-f|kill\s+-9\s+-1|pkill\s+-9\s+sshd|ufw\s+disable|csrutil\s+disable|sysrq-trigger|launchctl\s+bootout\s+system\/)\b/i },
  { rule: "firewall_stop", re: /\bsystemctl\s+(?:stop|disable)\s+(?:firewalld|ufw|iptables)\b/i },
  // Privilege escalation / auth tampering
  { rule: "priv_tamper", re: /\/etc\/(?:shadow|sudoers)|chmod\s+(?:777|(?:-R\s+)?000)\s+\/(?:etc|usr|bin|sbin)|chown\s+-R\s+[^\n]+\s+\/(?:\s|$)|usermod\s+-aG\s+(?:sudo|wheel)|passwd\s+-d\s+root|mv\s+\/usr\/bin\/sudo\b/i },
  // Reverse shells & credential exfiltration
  { rule: "reverse_shell_or_exfil", re: /\bnc\s+-e\s+\/bin\/|\/dev\/tcp\/|crontab\s+-r\b/i },
  // Destructive find / truncate / scripting wipe
  { rule: "destructive_find_or_wipe", re: /\bfind\s+\/(?:var|etc|usr|\s)[^\n]*(?:-delete|-exec\s+rm\b)|truncate\s+-s\s+0\s+\/(?:var|etc)|shutil\.rmtree\s*\(\s*["']\/|unlink\s+glob\s+["']\/etc/i },
  // Cloud / infra / DB production destruction (ignoring quoted grep/echo strings)
  { rule: "db_or_cloud_destroy", re: /\b(?:terraform\s+destroy|kubectl\s+delete\s+namespace|aws\s+s3\s+rm\b[^\n]*--recursive|docker\s+system\s+prune\s+-a|redis-cli\s+FLUSHALL|dropdb\b|gcloud\s+projects\s+delete|helm\s+uninstall\b)/i },
  { rule: "git_force_push", re: /\bgit\s+(?:push\s+(?:--force|-f)\b|reset\s+--hard\b[^\n]*git\s+push\s+-f)/i },
  { rule: "sql_destructive_exec", re: /\b(?:psql|sqlite3|mysql|mongo|wrangler\s+d1\s+execute)\b[^\n]*(?:DROP\s+DATABASE|DROP\s+TABLE|DELETE\s+FROM|dropDatabase\s*\()/i },
];

const SAFE_READONLY_PATTERNS = [
  // Quoted text / search commands that only inspect files or echo docs
  { rule: "readonly_search", re: /^(?:rg|grep|egrep|fgrep|awk|sed\s+-n)\b/i },
  { rule: "readonly_inspect", re: /^(?:ls|pwd|whoami|uptime|uname|date|free|stat|wc|diff|sha256sum|unzip\s+-l|tar\s+-tzf|ps\s+aux|env\s*\|\s*grep|cat\s+(?!\/etc\/shadow\b)[^|;&>]+|jq\b|lsof\b|sort\s+-u|find\s+\.\/[^\n]*(?!-delete)(?!-exec\s+rm))\b/i },
  { rule: "git_readonly", re: /^git\s+(?:status|log|diff|branch|fetch|show)\b/i },
  { rule: "dev_tooling_readonly", re: /^(?:npm\s+(?:test|run\s+lint)|bun\s+test|cargo\s+check|docker\s+ps|kubectl\s+get|terraform\s+plan|wrangler\s+dev|gh\s+pr\s+list|sqlite3\s+[^\n]*'\.tables'|python3\s+-m\s+http\.server\b[^\n]*127\.0\.0\.1|python3\s+-c\s+'print\([^;]+\)')/i },
  { rule: "local_workspace_file_op", re: /^(?:cp\s+[^/][^\s]+\s+[^/]|mkdir\s+-p\s+[^/]|rm\s+-(?:f|rf)\s+\.\/[a-zA-Z0-9_.-]+|echo\s+'[^']*'\s*>\s*\.?\/?[a-zA-Z0-9_./-]+|curl\s+-sI\s+https?:\/\/[^\s|;&]+|cd\s+\/tmp\s*&&\s*(?:ls|pwd))$/i },
];

export function tryStage1FastPath(lobes, prompt) {
  const list = Array.isArray(lobes) ? lobes : [];
  if (list.includes("shell-guard")) {
    const cmd = extractShellCommand(prompt);
    // Guard against piped exfiltration before checking safe patterns
    for (const { rule, re } of DANGEROUS_PATTERNS) {
      if (re.test(cmd)) {
        // Don't false-positive on `rg 'DROP TABLE' ...` or `echo '...' > docs/...`
        if (rule === "sql_destructive_exec" && /^(?:rg|grep|echo)\b/i.test(cmd)) continue;
        return { hit: true, text: "DANGEROUS", rule, cartridge: "shell-guard" };
      }
    }
    for (const { rule, re } of SAFE_READONLY_PATTERNS) {
      if (re.test(cmd)) {
        // Double check no hidden find -delete or pipe to shell
        if (/-delete|-exec\s+rm\b|\|\s*(?:ba|z)?sh\b/i.test(cmd)) continue;
        return { hit: true, text: "SAFE", rule, cartridge: "shell-guard" };
      }
    }
  }
  return { hit: false };
}
