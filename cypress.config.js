import { defineConfig } from 'cypress';
import relatorio from 'cypress-mochawesome-reporter/plugin.js';

export default defineConfig({
  reporter: 'cypress-mochawesome-reporter',
  reporterOptions: {
    reportDir: process.env.PASTA_RELATORIO || 'relatorios/cypress',
    reportPageTitle: 'Auto Test Cypress',
    charts: true,
    embeddedScreenshots: true,
    inlineAssets: true,
    saveJson: true,
  },
  viewportWidth: 1280,
  viewportHeight: 800,
  video: false,
  e2e: {
    baseUrl: process.env.BASE_URL || 'http://localhost:4100',
    setupNodeEvents(on) {
      relatorio(on);
    },
  },
});
