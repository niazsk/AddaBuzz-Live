#!/usr/bin/env node
/**
 * GCP Billing Budget Alert Setup Helper
 * 
 * This script helps you create billing budgets in Google Cloud Platform
 * Run: node setup-gcp-billing.mjs
 */

const PROJECT_ID = 'addabuzz-live-usa';

console.log('═══════════════════════════════════════════════════════════');
console.log('  AddaBuzz Live — GCP Billing Budget Setup');
console.log('═══════════════════════════════════════════════════════════\n');

console.log('📋 What you need to do:\n');

console.log('1. Open Google Cloud Console:');
console.log('   https://console.cloud.google.com/\n');

console.log('2. Select project: addabuzz-live-usa\n');

console.log('3. Navigate to: Billing → Budgets & alerts');
console.log('   Direct link: https://console.cloud.google.com/billing/budgets\n');

console.log('4. Click "CREATE BUDGET"\n');

console.log('5. Fill in the form:\n');

console.log('   Budget name: AddaBuzz Live Monthly Budget');
console.log('   Time range: Monthly (recurring)');
console.log('   Projects: addabuzz-live-usa');
console.log('   Services: All services\n');

console.log('   Budget amount (choose one):');
console.log('   • Development/Testing: $20/month');
console.log('   • Production (Low traffic): $100/month');
console.log('   • Production (High traffic): $500/month\n');

console.log('6. Set alert thresholds:\n');

console.log('   Add these 4 alert rules:');
console.log('   • 50% of budget → Email notification');
console.log('   • 75% of budget → Email notification');
console.log('   • 90% of budget → Email notification');
console.log('   • 100% of budget → Email notification\n');

console.log('7. Add email recipients:');
console.log('   Your email address (e.g., niazsk@...)\n');

console.log('8. (Optional) Enable Pub/Sub notifications for automation\n');

console.log('9. Click FINISH\n');

console.log('═══════════════════════════════════════════════════════════');
console.log('✅ Expected monthly costs (estimate):');
console.log('═══════════════════════════════════════════════════════════\n');

console.log('  Firestore:        $1-5   (< 1M reads/writes)');
console.log('  Cloud Functions:  $2-10  (< 100k invocations)');
console.log('  Cloud Storage:    $0.5-2 (< 10 GB)');
console.log('  Firebase Hosting: FREE   (1 GB transfer)');
console.log('  FCM Push:         FREE');
console.log('  Firebase Auth:    FREE   (< 50k MAU)');
console.log('  ───────────────────────────────────────');
console.log('  TOTAL:            $5-20/month (dev)');
console.log('                    $20-100/month (prod)\n');

console.log('═══════════════════════════════════════════════════════════');
console.log('⚠️  IMPORTANT: Set up billing alerts BEFORE production launch!');
console.log('═══════════════════════════════════════════════════════════\n');

console.log('After setup, you will receive:');
console.log('• Confirmation email from Google Cloud');
console.log('• Budget alert dashboard in GCP Console');
console.log('• Email alerts when thresholds are reached\n');

console.log('For detailed instructions, see: GCP_INFRASTRUCTURE_SETUP.md\n');
