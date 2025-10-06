#!/usr/bin/env node

const os = require('os');

console.log('🔍 HomeDashV4 Network Configuration Helper\n');

const networkInterfaces = os.networkInterfaces();
const PORT = process.env.PORT || 3000;

console.log('📡 Available Network Interfaces:');
console.log('================================');

Object.keys(networkInterfaces).forEach(interfaceName => {
  const interfaces = networkInterfaces[interfaceName];
  console.log(`\n${interfaceName}:`);
  
  interfaces.forEach(interface => {
    if (interface.family === 'IPv4') {
      const type = interface.internal ? 'Internal' : 'External';
      const url = `http://${interface.address}:${PORT}`;
      console.log(`  ${type}: ${interface.address} → ${url}`);
    }
  });
});

console.log('\n🌐 Access Instructions:');
console.log('======================');
console.log('1. From the same device:');
console.log(`   http://localhost:${PORT}`);
console.log(`   http://127.0.0.1:${PORT}`);

console.log('\n2. From other devices on the same network:');
Object.keys(networkInterfaces).forEach(interfaceName => {
  const interfaces = networkInterfaces[interfaceName];
  interfaces.forEach(interface => {
    if (interface.family === 'IPv4' && !interface.internal) {
      console.log(`   http://${interface.address}:${PORT}`);
    }
  });
});

console.log('\n⚠️  Troubleshooting:');
console.log('==================');
console.log('• Make sure all devices are on the same WiFi network');
console.log('• Check Windows Firewall allows connections on port ' + PORT);
console.log('• Try disabling antivirus temporarily');
console.log('• Restart your router if devices can\'t see each other');

console.log('\n🔧 Windows Firewall Fix:');
console.log('========================');
console.log('Run as Administrator:');
console.log(`netsh advfirewall firewall add rule name="HomeDashV4" dir=in action=allow protocol=TCP localport=${PORT}`);

console.log('\n📱 Mobile Device Access:');
console.log('=========================');
console.log('• Use the Network URL (not localhost)');
console.log('• Make sure mobile device is on same WiFi');
console.log('• Some corporate WiFi blocks device-to-device communication');
