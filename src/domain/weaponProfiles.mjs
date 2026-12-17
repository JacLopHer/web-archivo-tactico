const normalize = (value) =>
  value
    .toLocaleLowerCase()
    .replace(/[\s()+\-[\]\/]/g, '')
    .replace(/ss+/g, 's');

function weaponKeys(name) {
  const normalized = normalize(name);
  const singularized = normalized.endsWith('s') ? normalized.slice(0, -1) : normalized;
  return [normalized, singularized];
}

export function splitEquipmentNames(equipment) {
  return equipment
    .split(/[|,]/)
    .map((name) => name.trim())
    .filter(Boolean);
}

export function createWeaponIndex(weapons) {
  const normalizedEntries = new Map();

  for (const weapon of weapons) {
    for (const name of [weapon.name, ...(weapon.aliases ?? [])]) {
      for (const key of weaponKeys(name)) {
        normalizedEntries.set(key, weapon);
      }
    }
  }

  return {
    get(key) {
      return normalizedEntries.get(normalize(String(key)));
    },
    has(key) {
      return normalizedEntries.has(normalize(String(key)));
    },
    values() {
      return normalizedEntries.values();
    },
    entries() {
      return normalizedEntries.entries();
    },
    [Symbol.iterator]() {
      return normalizedEntries[Symbol.iterator]();
    },
  };
}

export function getRangeModifiers(weapon) {
  return weapon.rangeModifiers.trim()
    ? weapon.rangeModifiers.split(',').map((modifier) => modifier.trim())
    : [];
}

export function getRangeModifierLabel(value) {
  return value === '--' ? '' : value;
}

// Equipo automático y periféricos: no son armas y no tienen perfil de arma.
const EQUIPMENT_ONLY = /^(ECM\b|Cobertura Desplegable|KOBARUTO|TURTLEMEK|SymbioBomb)/i;

function findWeapon(index, name) {
  const exact = index.get(normalize(name));
  const match = name.match(/^(.*\S)\s*[([]([^)\]]*)[)\]]$/);
  const base = !exact && match ? index.get(normalize(match[1])) : undefined;
  const found = exact ?? base;
  const modifier = !exact ? match?.[2].trim() : undefined;
  if (found && /\bMULTI$/i.test(found.name) && /\bModos:/i.test(found.properties)) {
    const modePrefix = `${normalize(found.name)}modo`;
    const modes = [...new Set(index.values())].filter((weapon) => normalize(weapon.name).startsWith(modePrefix));
    if (modes.length) return { modes, modifier };
  }
  if (exact) return { profile: exact };

  // El arma siempre es la base; el modificador (+1DE, PS=6, -3, Shock...) se muestra solo como texto.
  if (base) return { profile: base, modifier };

  // Si el arma solo existe por modos, se devuelve una fila por cada modo.
  const modePrefix = `${normalize(match ? match[1] : name)}modo`;
  const modes = [...new Set(index.values())].filter((weapon) => normalize(weapon.name).startsWith(modePrefix));
  return modes.length ? { modes, modifier: match?.[2].trim() } : {};
}

export function getProfileWeapons(profile, index) {
  return [
    ...splitEquipmentNames(profile.rangedEquipment).map((name) => ({ name, category: 'CD / EQ' })),
    ...splitEquipmentNames(profile.meleeEquipment).map((name) => ({ name, category: 'CC' })),
  ].flatMap(({ name, category }) => {
    const { profile: found, modes, modifier } = findWeapon(index, name);
    if (modes) return modes.map((weapon) => ({ name: weapon.name, category, profile: weapon, modifier }));
    if (!found && EQUIPMENT_ONLY.test(name)) return [{ name, category, profile: undefined, equipment: true }];
    return [{ name, category, profile: found, modifier }];
  });
}

export function groupCompactWeaponModes(weapons) {
  const groups = [];
  for (const weapon of weapons) {
    const match = weapon.profile && weapon.name.match(/^(.+\bMULTI)\s+\(Modo\s+(.+)\)$/i);
    const previous = groups.at(-1);
    const first = previous?.kind === 'modes' ? previous.modes[0].weapon : undefined;
    const sameRangeAndDetails = first && weapon.profile.rangeModifiers === first.profile.rangeModifiers
      && weapon.profile.rangeNote === first.profile.rangeNote
      && weapon.profile.verificationStatus === first.profile.verificationStatus
      && weapon.profile.verificationNote === first.profile.verificationNote;
    if (match && previous?.kind === 'modes' && previous.name === match[1]
      && previous.category === weapon.category && previous.modifier === weapon.modifier
      && sameRangeAndDetails && !previous.modes.some((mode) => mode.label === match[2])) {
      previous.modes.push({ label: match[2], weapon });
    } else if (match && weapon.profile.rangeModifiers && !weapon.profile.rangeNote) {
      groups.push({ kind: 'modes', name: match[1], category: weapon.category, modifier: weapon.modifier, modes: [{ label: match[2], weapon }] });
    } else {
      groups.push({ kind: 'single', weapon });
    }

  }
  return groups.flatMap((group) => group.kind === 'modes' && group.modes.length === 1
    ? [{ kind: 'single', weapon: group.modes[0].weapon }]
    : [group]);
}

export function getCompactModeProperties(modes) {
  const properties = new Map();
  for (const { label, weapon } of modes) {
    const text = weapon.profile.properties;
    if (!text) continue;
    if (!properties.has(text)) properties.set(text, []);
    properties.get(text).push(label);
  }
  if (properties.size === 1 && modes.every(({ weapon }) => weapon.profile.properties)) {
    return properties.keys().next().value;
  }
  return [...properties].map(([text, labels]) => `${labels.join('/')}: ${text}`).join(' · ');
}
