/**
 * TELECOOP POS 2 — Frontend Configuration
 *
 * After deploying gas/Code.gs as a Google Apps Script Web App:
 *   1. Paste your Web App URL below into GAS_WEB_APP_URL.
 *   2. Example: 'https://script.google.com/macros/s/AKfycb.../exec'
 *
 * When GAS_WEB_APP_URL is empty (''), the app automatically runs in local Demo Mode
 * using sample TELECOOP members so you can test the full UI offline.
 */
window.APP_CONFIG = {
  GAS_WEB_APP_URL: 'https://script.google.com/macros/s/AKfycbyjBggVhY7VAj9M6fWQoWQlEFEsV-fKB4C9VYIJjM-WmFOC3HW44tmjvSS7L7xsrrip/exec',
  SPLASH_DURATION_MS: 3500,
  YEARS: [2026, 2027, 2028],
  APP_TITLE: 'TELECOOP POS 2',

  // Used only when GAS_WEB_APP_URL is empty (Demo Mode)
  DEMO_PIN: '0000',
  DEMO_CASHIER_EMAIL: 'evangelinelagasca17@gmail.com',
  DEMO_LAST_RECEIPT_NO: 22000695,
  DEMO_MEMBERS: [
    {
      accountNumber: '3030338',
      fullname: 'Christine Ariola Mangawang',
      status: 'Active',
      server: '1',
      membershipLevel: 'Level 1 - 1000',
      dueDate: '30th',
      defaultAmount: 1000
    },
    {
      accountNumber: '1015383',
      fullname: 'John Mark Paculanan',
      status: 'Caste',
      server: 'Caste',
      membershipLevel: 'Promo - 300',
      dueDate: '15th',
      defaultAmount: 300
    },
    {
      accountNumber: '3015022',
      fullname: 'Mary Joy Paras',
      status: 'Inactive',
      server: '1',
      membershipLevel: 'Level 2 - 1500',
      dueDate: '15th',
      defaultAmount: 1500
    },
    {
      accountNumber: '1030376',
      fullname: 'Michael Antonio',
      status: 'Caste',
      server: 'Caste',
      membershipLevel: 'Promo - 600',
      dueDate: '30th',
      defaultAmount: 600
    },
    {
      accountNumber: '1015304',
      fullname: 'Michael Relucio',
      status: 'Active',
      server: '1',
      membershipLevel: 'Level 1 - 1000',
      dueDate: '15th',
      defaultAmount: 1000
    },
    {
      accountNumber: '2015002',
      fullname: 'Kheizen Consignado',
      status: 'Active',
      server: '1',
      membershipLevel: 'Level 1 - 1000',
      dueDate: '15th',
      defaultAmount: 1000
    },
    {
      accountNumber: '4030101',
      fullname: 'Sample Level 3 Member',
      status: 'Active',
      server: '2',
      membershipLevel: 'Level 3 - 2000',
      dueDate: '30th',
      defaultAmount: 2000
    },
    // Included in raw demo list to verify strict exclusion of Free & Yearly
    {
      accountNumber: '1030107',
      fullname: 'Jeric Cuartero',
      status: 'Free',
      server: 'Free',
      membershipLevel: 'Super Promo',
      dueDate: '15th',
      defaultAmount: 0
    },
    {
      accountNumber: '1015399',
      fullname: 'Miguelito Cuartero',
      status: 'Yearly',
      server: 'Yearly',
      membershipLevel: 'Super Promo',
      dueDate: '15th',
      defaultAmount: 0
    }
  ],
  DEMO_PAID_MAP: {
    '3030338': {
      '2026': [
        'January', 'February', 'March', 'April', 'May', 'June',
        'July', 'August', 'September', 'October', 'November'
      ]
    },
    '1015383': {
      '2026': [
        'January', 'February', 'March', 'April', 'May', 'June',
        'July', 'August', 'September', 'October'
      ]
    },
    '3015022': {
      '2026': [
        'January', 'February', 'March', 'April', 'May', 'June',
        'July', 'August', 'September'
      ]
    },
    '1030376': {
      '2026': ['January', 'February', 'March', 'April', 'May', 'June']
    },
    '1015304': {
      '2026': [
        'January', 'February', 'March', 'April', 'May', 'June',
        'July', 'August', 'September', 'October', 'November'
      ]
    }
  }
};
