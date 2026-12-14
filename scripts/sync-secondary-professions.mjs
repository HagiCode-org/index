import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const defaultProjectRoot = path.resolve(scriptDir, '..');
const defaultSourceFile = path.join(defaultProjectRoot, 'src', 'data', 'secondary-professions.catalog.json');
const defaultPublishedFile = path.join(defaultProjectRoot, 'public', 'secondary-professions', 'index.json');
const defaultCatalogFile = path.join(defaultProjectRoot, 'src', 'data', 'public', 'index-catalog.json');
const defaultBackendFallbackFile = path.resolve(defaultProjectRoot, '..', 'hagicode-core', 'src', 'PCode.Web', 'Assets', 'secondary-professions.index.json');
const defaultAgentCliPresetFile = path.join(defaultProjectRoot, 'src', 'data', 'agent-cli-presets.yaml');
const publishedPath = '/secondary-professions/index.json';
const catalogEntryId = 'secondary-professions';
// Retired providers must never re-enter the catalog through an import or hand edit.
// Keep in sync with repos/hagicode-core/docs/retired-providers.md.
const retiredPrimaryFamilies = Object.freeze(['reasonix']);
const retiredReferencePattern = /reasonix/i;
// Every catalog entry declares one of these groups; the Libs ranker reads them.
const preferenceGroups = Object.freeze(['claude', 'claude-compatible', 'gpt', 'other']);
// The only entry allowed to omit agent CLI families. Any other pin is rejected.
const pinnedEntryIds = Object.freeze(['secondary-copilot-fusion']);
// Agent CLIs that take only their own native model ids. The Grok CLI rejects a bare id such as 'claude-sonnet-5-5'
// ("Cannot use this model ... Available models: grok-4.7-medium, ..."), so a model of another family never lists these
// CLIs, and a model of the CLI's own family lists only that CLI. Gateway-routed models reach it through Magpie rows instead.
const nativeOnlyPrimaryFamilies = Object.freeze(['grok']);

const catalogEntryTemplate = Object.freeze({
  id: catalogEntryId,
  title: 'Secondary Profession Catalog',
  description: '镜像发布系统默认副职业目录的稳定 JSON 入口。',
  path: publishedPath,
  category: 'catalogs',
  sourceRepo: 'repos/index',
  status: 'published',
  sourceUrl: 'https://github.com/HagiCode-org/site/tree/main/repos/index/src/data/secondary-professions.catalog.json',
});

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

function stableJson(value) {
  return `${JSON.stringify(value, null, 2)}\n`;
}

function normalizeString(value, fieldName, { optional = false } = {}) {
  if (value == null || value === '') {
    if (optional) {
      return null;
    }

    throw new Error(`${fieldName} must be a non-empty string.`);
  }

  assert(typeof value === 'string', `${fieldName} must be a string.`);
  const trimmed = value.trim();
  if (!trimmed) {
    if (optional) {
      return null;
    }

    throw new Error(`${fieldName} must be a non-empty string.`);
  }

  return trimmed;
}

function normalizeStringArray(value, fieldName) {
  if (value == null) {
    return [];
  }

  assert(Array.isArray(value), `${fieldName} must be an array.`);
  const normalized = value.map((entry, index) => normalizeString(entry, `${fieldName}[${index}]`));
  assert(new Set(normalized).size === normalized.length, `${fieldName} entries must be unique.`);
  return normalized;
}

function normalizeDefaultParameters(value, fieldName) {
  if (value == null) {
    return {};
  }

  assert(value && typeof value === 'object' && !Array.isArray(value), `${fieldName} must be an object.`);
  const normalized = {};
  for (const [key, itemValue] of Object.entries(value)) {
    const normalizedKey = normalizeString(key, `${fieldName} key`);
    if (itemValue == null) {
      normalized[normalizedKey] = null;
      continue;
    }

    assert(typeof itemValue === 'string', `${fieldName}.${normalizedKey} must be a string or null.`);
    normalized[normalizedKey] = itemValue.trim();
  }

  return normalized;
}

function normalizeFieldConstraints(value, fieldName) {
  if (value == null) {
    return [];
  }

  assert(Array.isArray(value), `${fieldName} must be an array.`);
  const keys = new Set();
  return value.map((item, index) => {
    assert(item && typeof item === 'object' && !Array.isArray(item), `${fieldName}[${index}] must be an object.`);
    const key = normalizeString(item.key, `${fieldName}[${index}].key`);
    assert(!keys.has(key.toLowerCase()), `${fieldName}[${index}].key must be unique.`);
    keys.add(key.toLowerCase());
    return {
      key,
      isRequired: Boolean(item.isRequired),
      isReadOnly: Boolean(item.isReadOnly),
      description: normalizeString(item.description, `${fieldName}[${index}].description`, { optional: true }),
    };
  });
}

export function readAgentCliFamilies(presetText, { excludedFamilies = retiredPrimaryFamilies } = {}) {
  const families = [...presetText.matchAll(/^\s*Family:\s*"([^"]+)"\s*$/gm)].map((match) => match[1].trim().toLowerCase());
  const unique = [...new Set(families)].filter((family) => !excludedFamilies.includes(family));
  assert(unique.length > 0, 'agent-cli-presets.yaml must declare at least one agent CLI family.');
  return unique;
}

function normalizeItem(item, index) {
  assert(item && typeof item === 'object' && !Array.isArray(item), `items[${index}] must be an object.`);
  const compatiblePrimaryFamilies = normalizeStringArray(item.compatiblePrimaryFamilies, `items[${index}].compatiblePrimaryFamilies`);
  const primaryProfessionId = normalizeString(item.primaryProfessionId, `items[${index}].primaryProfessionId`, { optional: true });

  for (const family of compatiblePrimaryFamilies) {
    assert(
      !retiredPrimaryFamilies.includes(family.toLowerCase()),
      `items[${index}].compatiblePrimaryFamilies must not reference retired family '${family}'.`,
    );
  }

  for (const [fieldName, value] of [['id', item.id], ['family', item.family], ['sourceLabel', item.sourceLabel]]) {
    assert(
      typeof value !== 'string' || !retiredReferencePattern.test(value),
      `items[${index}].${fieldName} must not reference a retired provider.`,
    );
  }

  assert(Number.isInteger(item.sortOrder), `items[${index}].sortOrder must be an integer.`);
  const preferenceGroup = normalizeString(item.preferenceGroup, `items[${index}].preferenceGroup`);
  assert(
    preferenceGroups.includes(preferenceGroup),
    `items[${index}].preferenceGroup must be one of ${preferenceGroups.join(', ')}.`,
  );
  const normalizedSummary = normalizeString(item.summary, `items[${index}].summary`, { optional: true });
  return {
    id: normalizeString(item.id, `items[${index}].id`),
    name: normalizeString(item.name, `items[${index}].name`),
    family: normalizeString(item.family, `items[${index}].family`),
    preferenceGroup,
    primaryProfessionId,
    ...(normalizedSummary ? { summary: normalizedSummary } : {}),
    icon: normalizeString(item.icon, `items[${index}].icon`, { optional: true }),
    sourceLabel: normalizeString(item.sourceLabel, `items[${index}].sourceLabel`),
    sortOrder: item.sortOrder,
    compatiblePrimaryFamilies,
    defaultParameters: normalizeDefaultParameters(item.defaultParameters, `items[${index}].defaultParameters`),
    fieldConstraints: normalizeFieldConstraints(item.fieldConstraints, `items[${index}].fieldConstraints`),
  };
}

function assertFamilyCoverage(items, agentCliFamilies) {
  for (const item of items) {
    // A native-only CLI is never part of the "every CLI" rule: it takes only the models of its own family.
    const generalFamilies = agentCliFamilies.filter((family) => !nativeOnlyPrimaryFamilies.includes(family));
    const nativeFamily = nativeOnlyPrimaryFamilies.find((family) => family === item.family.toLowerCase());

    if (nativeFamily) {
      assert(
        item.compatiblePrimaryFamilies.length === 1 && item.compatiblePrimaryFamilies[0] === nativeFamily,
        `${item.id} is a native ${nativeFamily} model and must list only '${nativeFamily}' in compatiblePrimaryFamilies.`,
      );
      continue;
    }

    const nativeOnlyListed = item.compatiblePrimaryFamilies.find((family) => nativeOnlyPrimaryFamilies.includes(family));
    assert(
      !nativeOnlyListed,
      `${item.id} must not list agent CLI family '${nativeOnlyListed}': that CLI accepts only its own native models.`,
    );

    const missing = generalFamilies.filter((family) => !item.compatiblePrimaryFamilies.includes(family));
    if (pinnedEntryIds.includes(item.id)) {
      assert(missing.length > 0, `${item.id} must stay pinned to fewer agent CLI families.`);
      continue;
    }

    assert(
      missing.length === 0,
      `${item.id} must list agent CLI family '${missing[0]}' in compatiblePrimaryFamilies; only ${pinnedEntryIds.join(', ')} may be pinned.`,
    );
  }
}

function assertLaunchModels(items) {
  for (const item of items) {
    assert(
      typeof item.defaultParameters.model === 'string' && item.defaultParameters.model.length > 0,
      `${item.id} must declare a non-empty defaultParameters.model.`,
    );
  }
}

function normalizeSourceCatalog(data, { agentCliFamilies }) {
  assert(data && typeof data === 'object' && !Array.isArray(data), 'Secondary profession source catalog must be an object.');
  const version = normalizeString(data.version, 'version');
  const publishedAt = normalizeString(data.publishedAt, 'publishedAt');
  assert(Number.isFinite(Date.parse(publishedAt)), 'publishedAt must be an ISO-8601 timestamp.');
  assert(Array.isArray(data.items), 'items must be an array.');

  const items = data.items.map((item, index) => normalizeItem(item, index));
  const ids = new Set();
  for (const item of items) {
    const normalizedId = item.id.toLowerCase();
    assert(!ids.has(normalizedId), `Duplicate secondary profession id '${item.id}'.`);
    ids.add(normalizedId);
  }

  assertFamilyCoverage(items, agentCliFamilies);
  assertLaunchModels(items);

  return {
    version,
    publishedAt: new Date(publishedAt).toISOString(),
    title: normalizeString(data.title, 'title', { optional: true }) ?? 'Secondary Profession Catalog',
    description: normalizeString(data.description, 'description', { optional: true }) ?? 'Stable secondary profession catalog.',
    items,
  };
}

function upsertCatalogEntry(catalog, publishedCatalog) {
  assert(catalog && typeof catalog === 'object' && Array.isArray(catalog.entries), 'index-catalog.json must expose an entries array.');
  const nextEntry = {
    ...catalogEntryTemplate,
    lastUpdated: publishedCatalog.publishedAt,
  };
  const entries = [...catalog.entries];
  const existingIndex = entries.findIndex((entry) => entry?.id === catalogEntryId);
  if (existingIndex >= 0) {
    entries[existingIndex] = {
      ...entries[existingIndex],
      ...nextEntry,
    };
  } else {
    entries.push(nextEntry);
  }

  return {
    ...catalog,
    entries,
  };
}

async function readJson(filePath) {
  return JSON.parse(await readFile(filePath, 'utf8'));
}

async function ensureMatches(filePath, expectedContent, label) {
  const actualContent = await readFile(filePath, 'utf8');
  assert(actualContent === expectedContent, `${label} is out of sync: ${filePath}`);
}

export async function syncSecondaryProfessions({
  sourceFile = defaultSourceFile,
  publishedFile = defaultPublishedFile,
  catalogFile = defaultCatalogFile,
  backendFallbackFile = defaultBackendFallbackFile,
  agentCliPresetFile = defaultAgentCliPresetFile,
  check = false,
} = {}) {
  const agentCliFamilies = readAgentCliFamilies(await readFile(agentCliPresetFile, 'utf8'));
  const sourceCatalog = normalizeSourceCatalog(await readJson(sourceFile), { agentCliFamilies });
  const publishedContent = stableJson(sourceCatalog);
  const catalog = upsertCatalogEntry(await readJson(catalogFile), sourceCatalog);
  const catalogContent = stableJson(catalog);

  if (check) {
    await ensureMatches(publishedFile, publishedContent, 'Published secondary profession catalog');
    await ensureMatches(backendFallbackFile, publishedContent, 'Bundled secondary profession fallback snapshot');
    await ensureMatches(catalogFile, catalogContent, 'Index catalog');
    return {
      outcome: 'checked',
      version: sourceCatalog.version,
      publishedAt: sourceCatalog.publishedAt,
      itemCount: sourceCatalog.items.length,
    };
  }

  await mkdir(path.dirname(publishedFile), { recursive: true });
  await mkdir(path.dirname(backendFallbackFile), { recursive: true });
  await writeFile(publishedFile, publishedContent, 'utf8');
  await writeFile(backendFallbackFile, publishedContent, 'utf8');
  await writeFile(catalogFile, catalogContent, 'utf8');

  return {
    outcome: 'synced',
    version: sourceCatalog.version,
    publishedAt: sourceCatalog.publishedAt,
    itemCount: sourceCatalog.items.length,
  };
}

async function main() {
  const check = process.argv.includes('--check');
  const result = await syncSecondaryProfessions({ check });
  process.stdout.write(`${check ? 'Verified' : 'Synced'} secondary profession catalog (${result.itemCount} items, version ${result.version}).\n`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
}
