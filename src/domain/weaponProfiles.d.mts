import type { TroopProfile, WeaponProfile } from '../types/catalog';

export function splitEquipmentNames(equipment: string): string[];
export function createWeaponIndex(weapons: WeaponProfile[]): Map<string, WeaponProfile>;
export function getRangeModifiers(weapon: WeaponProfile): string[];
export function getRangeModifierLabel(value: string): string;
export interface ResolvedWeapon {
  name: string;
  category: string;
  profile: WeaponProfile | undefined;
  modifier?: string;
  equipment?: boolean;
}
export type CompactWeaponGroup =
  | { kind: 'single'; weapon: ResolvedWeapon }
  | { kind: 'modes'; name: string; category: string; modifier?: string; modes: Array<{ label: string; weapon: ResolvedWeapon & { profile: WeaponProfile } }> };
export function getProfileWeapons(
  profile: TroopProfile,
  index: Map<string, WeaponProfile>,
): ResolvedWeapon[];
export function groupCompactWeaponModes(weapons: ResolvedWeapon[]): CompactWeaponGroup[];
export function getCompactModeProperties(modes: Extract<CompactWeaponGroup, { kind: 'modes' }>['modes']): string;
