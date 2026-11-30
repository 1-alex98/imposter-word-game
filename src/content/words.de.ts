import { mergeWordFiles } from './mergeWordFiles';

// Eager inside this module, but the module itself is loaded lazily by
// loadWords() → one chunk per language, not part of the initial bundle.
const files = import.meta.glob('./words/de/*.json', { eager: true, import: 'default' });

export default mergeWordFiles(files, 'de');
