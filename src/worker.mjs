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
import { handleFetch } from "./router.mjs";

export {
  LfmTrunk0DO, LfmTrunk1DO, LfmTrunk2DO, LfmTrunk3DO,
  LfmTrunk4DO, LfmTrunk5DO, LfmTrunk6DO, LfmTrunk7DO,
  LfmTrunk8DO, LfmTrunk9DO, LfmTrunk10DO, LfmTrunk11DO,
  LfmTrunk12DO, LfmTrunk13DO, LfmTrunk14DO, LfmTrunk15DO,
  LfmHead0DO, LfmHead1DO, LfmCoordDO,
};

function getCoord(env) {
  return env.LFM_COORD.get(env.LFM_COORD.idFromName("lfm2-lobe-spine"));
}

export default {
  fetch(request, env) {
    return handleFetch(request, env, { getCoord });
  },
};
