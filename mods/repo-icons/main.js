// Herdr's Spaces sidebar, where each repo brings its own icons (see remote-icon.js for the
// files it reads, on the space's own machine).
//
// Two halves meet in the shared "space.icons" map, the contract proposed in
// herdrdev/herdr-app#1183: { [space id]: { kind: "image" | "emoji" | "letter", value } }.
// check() writes the repo's icons there, marked source "repo"; avatar() draws whatever is
// there, so another mod's pick (any entry without source "repo") is drawn and never replaced.
// Spaces without an entry keep Herdr's colored letter avatar. A worktree row under its
// checkout shows an icon only when it is the worktree's own (icon.local or one for its name),
// not the repo's shared one, which its checkout's row already shows.

import { image } from "gpui-kit";
import { checking, panes, setShared, shared, spaces } from "herdr";
import Spaces, { where } from "./spaces-base.js";
import { findIcons } from "./remote-icon.js";

const ICONS = "space.icons";

export default class RepoIcons extends Spaces {
  avatar(w, t, fill, g) {
    const pick = (shared(ICONS) ?? {})[w.id];
    if (pick?.kind === "image" && pick.value) return image(pick.value).size(18).flex_none().rounded(5);
    if ((pick?.kind === "emoji" || pick?.kind === "letter") && pick.value) {
      return super.avatar({ ...w, name: pick.value }, t, fill, g);
    }
    return super.avatar(w, t, fill, g);
  }

  treeMark(w, t) {
    const pick = (shared(ICONS) ?? {})[w.id];
    if (pick?.kind === "image" && pick.value && (pick.source !== "repo" || pick.own)) {
      return image(pick.value).size(16).flex_none().rounded(4);
    }
    return super.treeMark(w, t);
  }

  // After the base has looked at a place's git, look for the icons its repo carries.
  // When the machine can't be asked, the spaces there keep what they showed.
  async check(key, cx) {
    await super.check(key, cx);
    const info = this.git[key];
    if (!info || checking()) return;
    const [on, cwd] = JSON.parse(key);
    let found;
    try {
      found = await findIcons(on, cwd, info.top);
    } catch {
      return;
    }
    const ps = panes();
    this.publish(spaces().filter((w) => where(w, ps) === key), found);
  }

  // This checkout's local icon wins, then the repo's icon for the space's name, then the repo's own.
  publish(here, { local, icon, named }) {
    const all = { ...(shared(ICONS) ?? {}) };
    const live = new Set(spaces().map((w) => w.id));
    let changed = false;
    for (const [id, pick] of Object.entries(all)) {
      if (pick?.source === "repo" && !live.has(id)) {
        delete all[id];
        changed = true;
      }
    }
    for (const w of here) {
      if (all[w.id] && all[w.id].source !== "repo") continue;
      const own = local ?? named[w.name.toLowerCase()];
      const value = own ?? icon;
      const next = value ? { kind: "image", value, source: "repo", ...(own && { own: true }) } : undefined;
      if (JSON.stringify(all[w.id]) === JSON.stringify(next)) continue;
      if (next) all[w.id] = next;
      else delete all[w.id];
      changed = true;
    }
    if (changed) setShared(ICONS, all);
  }
}
