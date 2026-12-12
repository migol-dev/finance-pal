import { type AppIconId, isAppIconId, resolveIconId } from "../icon-ids";
import {
  CATEGORY_EMOJI,
  CATEGORY_ICON,
  DEFAULT_CATEGORY_EMOJI,
  DEFAULT_CATEGORY_ICON,
} from "./constants";
import type { CustomCategory, IconRef } from "./types";

let _cachedCustomCategories: CustomCategory[] = [];

export function setCachedCustomCategories(customCategories?: CustomCategory[]) {
  _cachedCustomCategories = Array.isArray(customCategories) ? customCategories : [];
}

/** Obtiene el diccionario consolidado de categorías (generales + personalizadas del usuario) */
export function getCategoriesMap(customCategories?: CustomCategory[]): Record<string, string> {
  if (Array.isArray(customCategories)) {
    _cachedCustomCategories = customCategories;
  }
  const map: Record<string, string> = { ...DEFAULT_CATEGORY_EMOJI };
  const list = Array.isArray(customCategories) ? customCategories : _cachedCustomCategories;
  for (const c of list) {
    if (c && c.name) {
      map[c.name] = c.emoji || "🏷️";
    }
  }
  return map;
}

export function getCategoriesIconMap(customCategories?: CustomCategory[]): Record<string, AppIconId> {
  if (Array.isArray(customCategories)) {
    _cachedCustomCategories = customCategories;
  }
  const map: Record<string, AppIconId> = { ...DEFAULT_CATEGORY_ICON };
  const list = Array.isArray(customCategories) ? customCategories : _cachedCustomCategories;
  for (const c of list) {
    if (c && c.name) {
      map[c.name] = c.icon ?? resolveIconId(c.emoji, "tag");
    }
  }
  return map;
}

export function iconIdFor(cat: string, customCategories?: CustomCategory[]): AppIconId {
  const list = Array.isArray(customCategories) ? customCategories : _cachedCustomCategories;
  if (list.length > 0) {
    const custom = list.find((c) => c && c.name.toLowerCase() === cat.toLowerCase());
    if (custom) return custom.icon ?? resolveIconId(custom.emoji, "tag");
  }
  return CATEGORY_ICON[cat] ?? "cash";
}

export function emojiFor(cat: string, customCategories?: CustomCategory[]): string {
  const list = Array.isArray(customCategories) ? customCategories : _cachedCustomCategories;
  if (list.length > 0) {
    const custom = list.find((c) => c && c.name.toLowerCase() === cat.toLowerCase());
    if (custom) return custom.emoji || "🏷️";
  }
  return CATEGORY_EMOJI[cat] ?? "💸";
}

/** Resolve display info for any record that might carry an icon (translating legacy emojis to SVG IDs). */
export function iconFor(
  rec: { icon?: IconRef; category?: string; emoji?: string },
  customCategories?: CustomCategory[]
): IconRef {
  if (rec.icon?.kind === "image") return rec.icon;
  if (rec.icon?.kind === "icon") {
    return {
      kind: "icon",
      value: isAppIconId(rec.icon.value) ? rec.icon.value : resolveIconId(rec.icon.value, "sparkles"),
    };
  }
  if (rec.icon?.kind === "emoji") {
    return {
      kind: "icon",
      value: resolveIconId(rec.icon.value, iconIdFor(rec.category ?? "", customCategories)),
    };
  }
  if (rec.emoji) {
    return { kind: "icon", value: resolveIconId(rec.emoji, "sparkles") };
  }
  return { kind: "icon", value: iconIdFor(rec.category ?? "", customCategories) };
}
