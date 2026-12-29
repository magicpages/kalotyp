// The public demo. `.github/workflows/demo.yml` puts the released kalotyp.js
// and kalotyp.css next to this file, so visitors get what they'd install.

const get = (id) => document.getElementById(id);
const picture = get('picture');
const editButton = get('edit');
const fileInput = get('file');
const download = get('download');
const reset = get('reset');
const status = get('status');
const drop = get('drop');

const sample = { src: picture.src, alt: picture.alt };
/** What the editor opens: the sample's URL, or a picked or edited File. */
let current = sample.src;

// Kalotyp follows the `dark` class, like it does in Ghost's admin.
const darkMode = matchMedia('(prefers-color-scheme: dark)');
const applyTheme = () => document.documentElement.classList.toggle('dark', darkMode.matches);
darkMode.addEventListener('change', applyTheme);
applyTheme();

function show(source, alt) {
  if (picture.src.startsWith('blob:')) URL.revokeObjectURL(picture.src);
  current = source;
  // The size attributes only fit the sample.
  picture.removeAttribute('width');
  picture.removeAttribute('height');
  picture.src = source instanceof File ? URL.createObjectURL(source) : source;
  picture.alt = alt;
  status.textContent = '';
  download.hidden = true;
  reset.hidden = source === sample.src;
}

function use(file) {
  if (!file) return;
  if (!file.type.startsWith('image/')) {
    status.textContent = "That's not a picture. Try a JPEG, PNG or WebP file.";
    return;
  }
  show(file, 'Your picture');
}

function edit() {
  status.textContent = '';
  // Ghost's name for the editor it loads. These are the options Ghost passes.
  const editor = window.pintura.openDefaultEditor({
    src: current,
    util: 'crop',
    utils: ['crop', 'filter', 'finetune', 'redact', 'annotate', 'trim', 'frame', 'resize'],
    cropSelectPresetOptions: [
      [undefined, 'Custom'],
      [1, 'Square'],
      [2 / 1, '2:1'],
      [3 / 2, '3:2'],
      [4 / 3, '4:3'],
      [16 / 10, '16:10'],
      [16 / 9, '16:9'],
    ],
    locale: { labelButtonExport: 'Save and close' },
    willClose: () => true,
  });
  editor.on('process', ({ dest }) => {
    show(dest, 'Your edited picture');
    download.href = picture.src;
    download.download = dest.name;
    download.hidden = false;
    status.textContent = 'Saved! In Ghost, the new picture would now be in your post.';
  });
  editor.on('loaderror', () => {
    status.textContent = "Kalotyp couldn't open that picture. Please try another one.";
  });
}

picture.addEventListener('error', () => {
  if (current === sample.src) return;
  show(sample.src, sample.alt);
  status.textContent = "Your browser can't open that picture. Please try another one.";
});

editButton.addEventListener('click', edit);
get('choose').addEventListener('click', () => fileInput.click());
fileInput.addEventListener('change', () => {
  use(fileInput.files[0]);
  // So picking the same file again still counts as a change.
  fileInput.value = '';
});
reset.addEventListener('click', () => {
  show(sample.src, sample.alt);
  editButton.focus();
});

// A file dropped next to the picture would otherwise replace the whole page.
addEventListener('dragover', (event) => event.preventDefault());
addEventListener('drop', (event) => {
  event.preventDefault();
  drop.classList.remove('over');
  use(event.dataTransfer.files[0]);
});
drop.addEventListener('dragenter', () => drop.classList.add('over'));
drop.addEventListener('dragleave', () => drop.classList.remove('over'));

try {
  await import('./kalotyp.js');
  editButton.disabled = false;
} catch {
  status.textContent = "Kalotyp didn't load. Please reload the page and try again.";
}
