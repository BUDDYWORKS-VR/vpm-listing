const LISTING_URL = "{{ listingInfo.Url }}";

const PACKAGES = {
{{~ for package in packages ~}}
  "{{ package.Name }}": {
    name: "{{ package.Name }}",
    displayName: "{{ if package.DisplayName; package.DisplayName; end; }}",
    description: "{{ if package.Description; package.Description; end; }}",
    version: "{{ package.Version }}",
    author: {
      name: "{{ if package.Author.Name; package.Author.Name; end; }}",
      url: "{{ if package.Author.Url; package.Author.Url; end; }}",
    },
    dependencies: {
      {{~ for dependency in package.Dependencies ~}}
        "{{ dependency.Name }}": "{{ dependency.Version }}",
      {{~ end ~}}
    },
    keywords: [
      {{~ for keyword in package.Keywords ~}}
        "{{ keyword }}",
      {{~ end ~}}
    ],
    license: "{{ package.License }}",
    licenseUrl: "{{ package.LicenseUrl }}",
    zipUrl: "{{ package.ZipUrl }}",
  },
{{~ end ~}}
};

const $ = (id) => document.getElementById(id);

// Package managers that accept the listing via a URL scheme. ALCOM (1.2+) always
// registers alcom:, but only takes over vcc: when the user opts in.
const APPS = {
  vcc: { name: 'VCC', fullName: 'VRChat Creator Companion', scheme: 'vcc' },
  alcom: { name: 'ALCOM', fullName: 'ALCOM app', scheme: 'alcom' },
};
const addRepo = (app) => window.location.assign(`${app.scheme}://vpm/addRepo?url=${encodeURIComponent(LISTING_URL)}`);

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

const DEEP_LINKS = { addvpm: APPS.vcc, addalcom: APPS.alcom };
const params = new URLSearchParams(window.location.search);
const deepLinkKeys = [...params.keys()].filter((key) => Object.hasOwn(DEEP_LINKS, key.toLowerCase()));
if (deepLinkKeys.length > 0) {
  // Drop the parameters so a reload doesn't trigger the app again.
  deepLinkKeys.forEach((key) => params.delete(key));
  const query = params.toString();
  history.replaceState(null, '', window.location.pathname + (query ? `?${query}` : '') + window.location.hash);

  promptAddRepo(DEEP_LINKS[deepLinkKeys[0].toLowerCase()]);
}

// ---------- Copy buttons ----------

// A "Copied!" note pops up above the button. The button itself stays the same, so its
// width doesn't change and the URL field next to it doesn't shift.
document.querySelectorAll('.copy-button').forEach((button) => {
  const note = document.createElement('span');
  note.className = 'copy-note';
  note.setAttribute('role', 'status');
  button.append(note);

  let timer;
  button.addEventListener('click', async () => {
    const field = $(button.dataset.copyTarget);
    field.select();
    try {
      await navigator.clipboard.writeText(field.value);
    } catch {
      document.execCommand('copy');
    }
    note.textContent = 'Copied!';
    note.classList.add('is-visible');
    clearTimeout(timer);
    timer = setTimeout(() => note.classList.remove('is-visible'), 1200);
  });
});

// ---------- Search ----------

const searchInput = $('searchInput');
const searchEmpty = $('searchEmpty');
const packageRows = [...document.querySelectorAll('#packageList .package')];

searchInput.addEventListener('input', () => {
  const query = searchInput.value.trim().toLowerCase();
  let visible = 0;
  packageRows.forEach((row) => {
    const match = query === ''
      || row.dataset.packageName?.toLowerCase().includes(query)
      || row.dataset.packageId?.toLowerCase().includes(query);
    row.classList.toggle('hidden', !match);
    if (match) visible++;
  });
  searchEmpty.classList.toggle('hidden', visible > 0);
});

// ---------- Package info ----------

const infoDialog = $('packageInfoModal');
const info = {
  name: $('packageInfoName'),
  id: $('packageInfoId'),
  version: $('packageInfoVersion'),
  description: $('packageInfoDescription'),
  author: $('packageInfoAuthor'),
  dependencies: $('packageInfoDependencies'),
  keywords: $('packageInfoKeywords'),
  licenseText: $('packageInfoLicenseText'),
  licenseLink: $('packageInfoLicenseLink'),
};
const toggleBlock = (id, show) => $(id).classList.toggle('hidden', !show);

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
  if (!licenseCache.has(pkg.name)) {
    licenseCache.set(pkg.name, (async () => {
      for (const source of licenseSources(pkg)) {
        try {
          const response = await fetch(source.raw);
          if (response.ok) return { ...source, text: unwrapLicense((await response.text()).replace(/^(?:[ \t]*\r?\n)+/, '').trimEnd()) };
        } catch {
          // Try the next source.
        }
      }
      licenseCache.delete(pkg.name); // Allow a retry the next time the dialog opens.
      return null;
    })());
  }
  return licenseCache.get(pkg.name);
};

let shownPackageId = null;
const showLicense = async (pkg) => {
  const sources = licenseSources(pkg);
  toggleBlock('packageInfoLicenseBlock', sources.length > 0);
  if (sources.length === 0) return;

  info.licenseText.textContent = 'Loading license…';
  info.licenseText.scrollTop = 0;
  info.licenseLink.href = sources[0].page;

  const license = await loadLicense(pkg);
  if (shownPackageId !== pkg.name) return; // Another package was opened meanwhile.
  if (license) {
    info.licenseText.textContent = license.text;
    info.licenseLink.href = license.page;
  } else {
    info.licenseText.textContent = "Couldn't load the license text. Use the link below to read it on GitHub.";
  }
};

document.querySelectorAll('.rowPackageInfoButton').forEach((button) => {
  // Start loading the license as soon as the button is pointed at or focused,
  // so the text is usually there by the time the dialog opens.
  const preload = () => {
    const pkg = PACKAGES[button.dataset.packageId];
    if (pkg && licenseSources(pkg).length > 0) loadLicense(pkg);
  };
  button.addEventListener('pointerenter', preload);
  button.addEventListener('pointerdown', preload);
  button.addEventListener('focus', preload);

  button.addEventListener('click', () => {
    const packageId = button.dataset.packageId;
    const pkg = PACKAGES[packageId];
    if (!pkg) {
      console.error(`Did not find package ${packageId}. Packages available:`, PACKAGES);
      return;
    }

    info.name.textContent = pkg.displayName || pkg.name;
    info.id.textContent = packageId;
    info.version.textContent = `v${pkg.version}`;
    info.description.textContent = pkg.description;

    toggleBlock('packageInfoAuthorBlock', !!pkg.author.name);
    info.author.textContent = pkg.author.name;
    if (pkg.author.url) {
      info.author.href = pkg.author.url;
    } else {
      info.author.removeAttribute('href');
    }

    const deps = Object.entries(pkg.dependencies);
    toggleBlock('packageInfoDependenciesBlock', deps.length > 0);
    info.dependencies.replaceChildren(...deps.map(([name, version]) => {
      const li = document.createElement('li');
      const code = document.createElement('code');
      code.textContent = name;
      li.append(code, ` @ v${version}`);
      return li;
    }));

    toggleBlock('packageInfoKeywordsBlock', pkg.keywords.length > 0);
    info.keywords.replaceChildren(...pkg.keywords.map((keyword) => {
      const badge = document.createElement('span');
      badge.className = 'badge';
      badge.textContent = keyword;
      return badge;
    }));

    shownPackageId = packageId;
    showLicense(pkg);

    openDialog(infoDialog);
    infoDialog.scrollTop = 0;
  });
});
