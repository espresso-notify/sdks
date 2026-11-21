import { basePlugins } from './config/plugins';

export default ({ config }) => ({
  ...config,
  name: 'Shop',
  plugins: basePlugins(config),
});
