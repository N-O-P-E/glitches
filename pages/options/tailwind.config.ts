import { withUI } from '@extension/ui';

export default withUI({
  // Include @extension/ui src so classes used in shared components (rounded-card, card-header, etc.) get generated
  content: ['index.html', 'src/**/*.tsx', '../../packages/ui/src/**/*.tsx'],
});
