// The build passes this file through the same template engine as index.html, but it uses
// no template tags. Package data comes from the rendered page and from the index.json that
// is published next to it, so no package text ends up inside JavaScript source.

const $ = (id) => document.getElementById(id);
const LISTING_URL = $('vccUrlField').value;

// Package managers that accept the listing via a URL scheme. ALCOM (1.2+) always
// registers alcom:, but only takes over vcc: when the user opts in.
const APPS = {
  vcc: { name: 'VCC', fullName: 'VRChat Creator Companion', scheme: 'vcc' },
  alcom: { name: 'ALCOM', fullName: 'ALCOM app', scheme: 'alcom' },
};
const addRepo = (app) => window.location.assign(`${app.scheme}://vpm/addRepo?url=${encodeURIComponent(LISTING_URL)}`);

// ---------- Query parameters ----------
// Names are matched case-insensitively, so ?addVPM, ?addvpm and ?Package all work.

const getParam = (name) => {
  for (const [key, value] of new URLSearchParams(window.location.search)) {
    if (key.toLowerCase() === name) return value;
  }
  return null;
};

// Changes the address bar without adding a history entry. A null value removes the parameter.
const setParam = (name, value) => {
  const params = new URLSearchParams(window.location.search);
  [...params.keys()].filter((key) => key.toLowerCase() === name).forEach((key) => params.delete(key));
  if (value !== null) params.set(name, value);
  const query = params.toString();
  history.replaceState(null, '', window.location.pathname + (query ? `?${query}` : '') + window.location.hash);
};

// ---------- Dialogs ----------

const openDialog = (dialog) => {
  if (!dialog.open) dialog.showModal();
};

document.querySelectorAll('dialog').forEach((dialog) => {
  dialog.querySelectorAll('.modal-close').forEach((button) => {
    button.addEventListener('click', () => dialog.close());
  });
  // Close when clicking the backdrop (outside the dialog box).
  dialog.addEventListener('click', (e) => {
    if (e.target !== dialog) return;
    const r = dialog.getBoundingClientRect();
    const inside = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
    if (!inside) dialog.close();
  });
});

const helpDialog = $('addListingToVccHelp');
$('urlBarHelp').addEventListener('click', () => openDialog(helpDialog));

// ---------- Add to VCC / ALCOM prompt ----------
// Shown by the "Add to VCC" / "Add to ALCOM" buttons and by the ?addVPM / ?addALCOM deep links.
// Discord embed buttons only allow https links, so the embed points at
// https://repo.buddyworks.wtf/?addVPM (or ?addALCOM) and the page forwards to the URL scheme itself.

const promptDialog = $('addToVccPrompt');
let promptApp = APPS.vcc;
const promptAddRepo = (app) => {
  promptApp = app;
  for (const [field, value] of Object.entries(app)) {
    promptDialog.querySelectorAll(`[data-app="${field}"]`).forEach((el) => { el.textContent = value; });
  }
  $('addToVccPromptAlcomNote').classList.toggle('hidden', app !== APPS.alcom);
  openDialog(promptDialog);
  addRepo(app);
};
$('vccAddRepoButton').addEventListener('click', () => promptAddRepo(APPS.vcc));
$('alcomAddRepoButton').addEventListener('click', () => promptAddRepo(APPS.alcom));
$('addToVccPromptButton').addEventListener('click', () => addRepo(promptApp));
$('addToVccPromptHelp').addEventListener('click', () => {
  promptDialog.close();
  openDialog(helpDialog);
});

// ---------- Copy buttons ----------

// A "Copied!" note pops up above the button. The button itself stays the same, so its
// width doesn't change and the URL field next to it doesn't shift.
// The text comes from the input named by data-copy-target, or from data-copy-text.

// Without clipboard access (older browsers, plain http, a denied permission) the text is
// selected in a field and copied the old way. Text without a field of its own gets a
// hidden one next to the button: inside an open dialog, anything outside it can't be selected.
const copyText = async (text, field, button) => {
  field?.select();
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const source = field ?? document.createElement('textarea');
    if (!field) {
      source.value = text;
      source.readOnly = true;
      source.style.cssText = 'position:fixed;top:0;left:0;opacity:0;pointer-events:none';
      button.parentElement.append(source);
      source.focus({ preventScroll: true });
      source.select();
    }
    try {
      return document.execCommand('copy');
    } catch {
      return false;
    } finally {
      if (!field) {
        source.remove();
        button.focus();
      }
    }
  }
};

document.querySelectorAll('.copy-button').forEach((button) => {
  const note = document.createElement('span');
  note.className = 'copy-note';
  note.setAttribute('role', 'status');
  button.append(note);

  let timer;
  button.addEventListener('click', async () => {
    const field = button.dataset.copyTarget ? $(button.dataset.copyTarget) : null;
    const text = field ? field.value : button.dataset.copyText;
    if (!text) return;
    const copied = await copyText(text, field, button);
    note.textContent = copied ? 'Copied!' : "Couldn't copy";
    note.classList.add('is-visible');
    clearTimeout(timer);
    timer = setTimeout(() => note.classList.remove('is-visible'), 1200);
  });
});

// ---------- Search ----------
// Each row carries its name, id, description and keywords in data-search.
// Every word of the query has to appear somewhere in that text.

const searchInput = $('searchInput');
const searchEmpty = $('searchEmpty');
const packageRows = [...document.querySelectorAll('#packageList .package')];
const rowsById = new Map(packageRows.map((row) => [row.dataset.packageId.toLowerCase(), row]));
const findRow = (id) => rowsById.get(String(id).toLowerCase());

const filterPackages = () => {
  const terms = searchInput.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
  let visible = 0;
  packageRows.forEach((row) => {
    const text = (row.dataset.search ?? '').toLowerCase();
    const match = terms.every((term) => text.includes(term));
    row.classList.toggle('hidden', !match);
    if (match) visible++;
  });
  searchEmpty.classList.toggle('hidden', visible > 0);
};
searchInput.addEventListener('input', filterPackages);

searchInput.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && searchInput.value) {
    e.preventDefault();
    searchInput.value = '';
    filterPackages();
  }
});

// "/" jumps to the search box, unless you're typing somewhere or a dialog is open.
document.addEventListener('keydown', (e) => {
  if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented) return;
  const target = e.target;
  if (target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))) return;
  if (document.querySelector('dialog[open]')) return;
  e.preventDefault();
  searchInput.focus();
  searchInput.select();
});

// ---------- Listing data ----------
// index.json holds every version of every package. The page uses it for the details in
// the info dialog: author, dependencies, Unity version, the version list and the license.

const listing = fetch('index.json', { cache: 'no-cache' })
  .then((response) => (response.ok ? response.json() : Promise.reject(new Error(`HTTP ${response.status}`))))
  .then((data) => data.packages ?? {})
  .catch((error) => {
    console.error("Couldn't load index.json:", error);
    return null;
  });

// VPM versions are semantic versions: 1.2.3, 1.2.3-beta.1, 1.2.3+build.
const parseVersion = (version) => {
  const text = String(version).split('+')[0];
  const dash = text.indexOf('-');
  return {
    core: (dash < 0 ? text : text.slice(0, dash)).split('.').map((part) => parseInt(part, 10) || 0),
    pre: dash < 0 ? [] : text.slice(dash + 1).split('.'),
  };
};
const compareVersions = (a, b) => {
  const x = parseVersion(a);
  const y = parseVersion(b);
  for (let i = 0; i < 3; i++) {
    const diff = (x.core[i] ?? 0) - (y.core[i] ?? 0);
    if (diff !== 0) return diff;
  }
  // A release sorts above its pre-releases.
  if (x.pre.length === 0 || y.pre.length === 0) return y.pre.length - x.pre.length;
  for (let i = 0; i < Math.min(x.pre.length, y.pre.length); i++) {
    const p = x.pre[i];
    const q = y.pre[i];
    if (p === q) continue;
    const pNum = /^\d+$/.test(p);
    const qNum = /^\d+$/.test(q);
    if (pNum && qNum) return Number(p) - Number(q);
    if (pNum !== qNum) return pNum ? -1 : 1;
    return p < q ? -1 : 1;
  }
  return x.pre.length - y.pre.length;
};

// Everything the dialog shows for one package. The row supplies what the page already
// rendered; index.json adds the rest when it loaded.
const packageDetails = async (id) => {
  const row = findRow(id);
  if (!row) return null;
  const packages = await listing;
  const entry = packages?.[row.dataset.packageId];
  const versions = entry ? Object.values(entry.versions).sort((a, b) => compareVersions(b.version, a.version)) : [];
  const manifest = entry?.versions[row.dataset.version] ?? versions[0] ?? null;
  return {
    id: row.dataset.packageId,
    version: row.dataset.version,
    zipUrl: row.querySelector('[data-link="zip"]')?.href ?? manifest?.url ?? '',
    licenseUrl: manifest?.licensesUrl ?? '',
    manifest,
    versions,
  };
};

// ---------- License text ----------
// The license is read from the package's GitHub repo: the LICENSE file at the tag of the
// release the listing serves, then the default branch, then the manifest's licensesUrl.
// raw.githubusercontent.com allows cross-origin reads, so the page can fetch it directly.

const GITHUB_FILE = /^https:\/\/github\.com\/([^/]+\/[^/]+)\/(?:raw|blob)\/(.+)$/;
const GITHUB_RELEASE = /^https:\/\/github\.com\/([^/]+\/[^/]+)\/releases\/download\/([^/]+)\//;

const licenseSources = (pkg) => {
  const sources = [];
  const release = pkg.zipUrl.match(GITHUB_RELEASE);
  if (release) {
    const [, repo, tag] = release;
    sources.push(
      { raw: `https://raw.githubusercontent.com/${repo}/${tag}/LICENSE`, page: `https://github.com/${repo}/blob/${tag}/LICENSE` },
      { raw: `https://raw.githubusercontent.com/${repo}/HEAD/LICENSE`, page: `https://github.com/${repo}/blob/HEAD/LICENSE` },
    );
  }
  if (pkg.licenseUrl) {
    const file = pkg.licenseUrl.match(GITHUB_FILE);
    sources.push(file
      ? { raw: `https://raw.githubusercontent.com/${file[1]}/${file[2]}`, page: `https://github.com/${file[1]}/blob/${file[2]}` }
      : { raw: pkg.licenseUrl, page: pkg.licenseUrl });
  }
  return sources;
};

// License files are hard-wrapped at ~80 columns, which leaves short orphan lines whenever
// the box is narrower. Join wrapped lines back into paragraphs so they wrap at the box width.
// A line counts as wrapped when it is long and the next line continues the same paragraph:
// not blank, not a list item and not indented further. Headings, lists and centered titles
// stay as they are.
const WRAPPED_LINE_LENGTH = 60;
const LIST_ITEM = /^(?:[-*•]|\d+[.)]|\(?[a-z0-9]{1,3}\))\s/i;
const indentOf = (line) => line.length - line.trimStart().length;
const unwrapLicense = (text) => {
  const lines = [];
  let previous = '';
  for (const line of text.split(/\r?\n/)) {
    const continues = previous.trimEnd().length >= WRAPPED_LINE_LENGTH
      && line.trim() !== ''
      && indentOf(line) <= indentOf(previous)
      && !LIST_ITEM.test(line.trimStart());
    if (continues) {
      lines[lines.length - 1] = `${lines[lines.length - 1].trimEnd()} ${line.trimStart()}`;
    } else {
      lines.push(line);
    }
    previous = line;
  }
  return lines.join('\n');
};

const licenseCache = new Map();
const loadLicense = (pkg) => {
  if (!licenseCache.has(pkg.id)) {
    licenseCache.set(pkg.id, (async () => {
      for (const source of licenseSources(pkg)) {
        try {
          const response = await fetch(source.raw);
          if (response.ok) return { ...source, text: unwrapLicense((await response.text()).replace(/^(?:[ \t]*\r?\n)+/, '').trimEnd()) };
        } catch {
          // Try the next source.
        }
      }
      licenseCache.delete(pkg.id); // Allow a retry the next time the dialog opens.
      return null;
    })());
  }
  return licenseCache.get(pkg.id);
};

// ---------- Package info ----------

const infoDialog = $('packageInfoModal');
const info = {
  name: $('packageInfoName'),
  id: $('packageInfoId'),
  version: $('packageInfoVersion'),
  unity: $('packageInfoUnity'),
  description: $('packageInfoDescription'),
  gumroad: $('packageInfoGumroad'),
  docs: $('packageInfoDocs'),
  zip: $('packageInfoZip'),
  share: $('packageInfoShare'),
  author: $('packageInfoAuthor'),
  dependencies: $('packageInfoDependencies'),
  keywords: $('packageInfoKeywords'),
  versions: $('packageInfoVersions'),
  licenseText: $('packageInfoLicenseText'),
  licenseLink: $('packageInfoLicenseLink'),
};
const toggleBlock = (id, show) => $(id).classList.toggle('hidden', !show);

// Shows a link button with the given address, or hides it when there is none.
const setLinkButton = (link, href) => {
  link.parentElement.classList.toggle('hidden', !href);
  if (href) link.href = href;
};

const unityLabel = (manifest) => {
  if (!manifest?.unity) return '';
  return `Unity ${manifest.unity}${manifest.unityRelease ? `.${manifest.unityRelease}` : ''}+`;
};

const shareUrl = (id) => `${window.location.origin}${window.location.pathname}?package=${encodeURIComponent(id)}`;

let shownPackageId = null;
const showLicense = async (pkg) => {
  const sources = licenseSources(pkg);
  toggleBlock('packageInfoLicenseBlock', sources.length > 0);
  if (sources.length === 0) return;

  info.licenseText.textContent = 'Loading license…';
  info.licenseText.scrollTop = 0;
  info.licenseLink.href = sources[0].page;

  const license = await loadLicense(pkg);
  if (shownPackageId !== pkg.id) return; // Another package was opened meanwhile.
  if (license) {
    info.licenseText.textContent = license.text;
    info.licenseLink.href = license.page;
  } else {
    info.licenseText.textContent = "Couldn't load the license text. Use the link below to read it on GitHub.";
  }
};

const renderVersions = (pkg) => {
  info.versions.replaceChildren(...pkg.versions.map((manifest) => {
    const li = document.createElement('li');
    const name = document.createElement('span');
    name.className = 'version-name';
    name.textContent = `v${manifest.version}`;
    li.append(name);

    if (manifest.version === pkg.version) {
      const badge = document.createElement('span');
      badge.className = 'badge';
      badge.textContent = 'Latest';
      li.append(badge);
    }

    const unity = unityLabel(manifest);
    if (unity) {
      const badge = document.createElement('span');
      badge.className = 'badge badge-muted';
      badge.textContent = unity;
      li.append(badge);
    }

    if (manifest.url) {
      const link = document.createElement('a');
      link.className = 'btn btn-small btn-icon';
      link.href = manifest.url;
      link.title = 'Download .zip';
      link.setAttribute('aria-label', `Download v${manifest.version} as .zip`);
      link.innerHTML = '<svg aria-hidden="true"><use href="#i-download"/></svg>';
      li.append(link);
    }
    return li;
  }));
  info.versions.scrollTop = 0;
};

// The parts that come from index.json. Hidden until it has loaded.
const DETAIL_BLOCKS = ['packageInfoAuthorBlock', 'packageInfoDependenciesBlock', 'packageInfoKeywordsBlock', 'packageInfoLicenseBlock', 'packageInfoVersionsBlock'];

const renderDetails = (pkg) => {
  const { manifest } = pkg;

  const unity = unityLabel(manifest);
  info.unity.textContent = unity;
  info.unity.classList.toggle('hidden', !unity);

  const author = typeof manifest?.author === 'string' ? { name: manifest.author } : (manifest?.author ?? {});
  toggleBlock('packageInfoAuthorBlock', !!author.name);
  info.author.textContent = author.name ?? '';
  if (author.url) {
    info.author.href = author.url;
  } else {
    info.author.removeAttribute('href');
  }

  const deps = Object.entries(manifest?.vpmDependencies ?? {});
  toggleBlock('packageInfoDependenciesBlock', deps.length > 0);
  info.dependencies.replaceChildren(...deps.map(([name, range]) => {
    const li = document.createElement('li');
    const code = document.createElement('code');
    code.textContent = name;
    const version = document.createElement('span');
    version.className = 'dep-range';
    version.textContent = range;
    li.append(code, ' ', version);
    return li;
  }));

  const keywords = manifest?.keywords ?? [];
  toggleBlock('packageInfoKeywordsBlock', keywords.length > 0);
  info.keywords.replaceChildren(...keywords.map((keyword) => {
    const badge = document.createElement('span');
    badge.className = 'badge';
    badge.textContent = keyword;
    return badge;
  }));

  toggleBlock('packageInfoVersionsBlock', pkg.versions.length > 0);
  renderVersions(pkg);

  showLicense(pkg);
};

// The dialog opens straight away with what the package row shows. The details from
// index.json follow as soon as it has loaded, which on a normal connection is before
// the dialog is first drawn. A slow or failed index.json never keeps the dialog shut.
const openPackage = (id) => {
  const row = findRow(id);
  if (!row) return false;
  const packageId = row.dataset.packageId;
  shownPackageId = packageId;

  info.name.textContent = row.querySelector('.package-name').textContent;
  info.id.textContent = packageId;
  info.version.textContent = `v${row.dataset.version}`;
  info.description.textContent = row.querySelector('.package-description').textContent;
  info.unity.classList.add('hidden');
  DETAIL_BLOCKS.forEach((block) => toggleBlock(block, false));

  setLinkButton(info.gumroad, row.dataset.gumroad);
  setLinkButton(info.docs, row.dataset.docs);
  setLinkButton(info.zip, row.querySelector('[data-link="zip"]')?.href);
  info.share.dataset.copyText = shareUrl(packageId);

  setParam('package', packageId);
  openDialog(infoDialog);
  infoDialog.querySelector('.modal-body').scrollTop = 0;

  packageDetails(packageId).then((pkg) => {
    if (shownPackageId === pkg.id) renderDetails(pkg); // Unless it was closed or another package opened meanwhile.
  });
  return true;
};

// Closing the dialog takes ?package= back out of the address bar.
infoDialog.addEventListener('close', () => {
  shownPackageId = null;
  setParam('package', null);
});

document.querySelectorAll('.rowPackageInfoButton').forEach((button) => {
  // Start loading the license as soon as the button is pointed at or focused,
  // so the text is usually there by the time the dialog opens.
  const preload = async () => {
    const pkg = await packageDetails(button.dataset.packageId);
    if (pkg && licenseSources(pkg).length > 0) loadLicense(pkg);
  };
  button.addEventListener('pointerenter', preload);
  button.addEventListener('pointerdown', preload);
  button.addEventListener('focus', preload);

  button.addEventListener('click', () => openPackage(button.dataset.packageId));
});

// ---------- Deep links ----------
// ?addVPM / ?addALCOM open the Add to VCC / ALCOM prompt. ?package=<id> opens that package's info dialog.

const deepLinkApp = getParam('addvpm') !== null ? APPS.vcc : getParam('addalcom') !== null ? APPS.alcom : null;
if (deepLinkApp) {
  // Drop the parameters so a reload doesn't trigger the app again.
  setParam('addvpm', null);
  setParam('addalcom', null);
  setParam('package', null);
  promptAddRepo(deepLinkApp);
} else {
  const linked = getParam('package');
  if (linked !== null && !findRow(linked)) setParam('package', null);
  else if (linked !== null) openPackage(linked);
}
