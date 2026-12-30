export {
  BitNetTrunk0DO, BitNetTrunk1DO, BitNetTrunk2DO, BitNetTrunk3DO, BitNetTrunk4DO,
  BitNetHead0DO, BitNetHead1DO, BitNetHead2DO, BitNetHead3DO,
} from "./spine_bitnet.mjs";
export { LobeJitDO } from "./jit_do.mjs";
import lobeGuardWasm from "./lobe_guard.wasm";
import { registerBundledBloodGuard } from "./blood_guard.mjs";
registerBundledBloodGuard(lobeGuardWasm);
import {
  LfmTrunk0DO, LfmTrunk1DO, LfmTrunk2DO, LfmTrunk3DO,
  LfmTrunk4DO, LfmTrunk5DO, LfmTrunk6DO, LfmTrunk7DO,
  LfmTrunk8DO, LfmTrunk9DO, LfmTrunk10DO, LfmTrunk11DO,
  LfmTrunk12DO, LfmTrunk13DO, LfmTrunk14DO, LfmTrunk15DO,
  LfmHead0DO, LfmHead1DO, LfmCoordDO,
} from "./spine_lfm2.mjs";
import { LobePagerDO } from "./spine_pager.mjs";
import { handleFetch } from "./router.mjs";

export {
  LfmTrunk0DO, LfmTrunk1DO, LfmTrunk2DO, LfmTrunk3DO,
  LfmTrunk4DO, LfmTrunk5DO, LfmTrunk6DO, LfmTrunk7DO,
  LfmTrunk8DO, LfmTrunk9DO, LfmTrunk10DO, LfmTrunk11DO,
  LfmTrunk12DO, LfmTrunk13DO, LfmTrunk14DO, LfmTrunk15DO,
  LfmHead0DO, LfmHead1DO, LfmCoordDO, LobePagerDO,
};

function getCoord(env) {
  return env.LFM_COORD.get(env.LFM_COORD.idFromName("lfm2-lobe-spine"));
}
function getJit(env, route = "default") {
  const slug = String(route || "default").toLowerCase().replace(/[^a-z0-9._-]+/g, "-").slice(0, 64) || "default";
  return env.LOBE_JIT.get(env.LOBE_JIT.idFromName("jit:" + slug));
}
function getPager(env, modelKey = "lfm2-1.2b") {
  const name = modelKey === "lfm2-700m" ? "lfm2-700m-1do-pager" : "lfm2-1do-pager";
  return env.LOBE_PAGER.get(env.LOBE_PAGER.idFromName(name));
}

export default {
  fetch(request, env) {
    return handleFetch(request, env, { getCoord, getPager, getJit });
  },
};
