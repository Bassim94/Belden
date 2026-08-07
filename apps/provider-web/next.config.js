/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Shared workspace packages ship untranspiled TS; Next transpiles them for this app.
  transpilePackages: ['@belden/api-client', '@belden/localization', '@belden/shared-types', '@belden/ui-web'],
};

module.exports = nextConfig;
