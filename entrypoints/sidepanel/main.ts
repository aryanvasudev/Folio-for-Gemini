import { mountFolioUi } from '../../src/ui/app';

const root = document.getElementById('app');
if (root) {
  void mountFolioUi(root, { mode: 'sidepanel' });
}
