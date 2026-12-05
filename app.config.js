// Completa o app.json. O google-services.json (Firebase, para as notificações) não vai para o GitHub:
// nos builds do EAS ele vem da variável de arquivo GOOGLE_SERVICES_JSON; no computador, do arquivo local.
module.exports = ({ config }) => ({
  ...config,
  android: {
    ...config.android,
    googleServicesFile: process.env.GOOGLE_SERVICES_JSON ?? './google-services.json',
  },
});
