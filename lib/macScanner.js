'use strict';

const { exec } = require('child_process');
const fs = require('fs');
const logger = require('./logger');

class MACPresenceChecker {
  constructor() {
    this.devices = this.loadDevices();
  }

  loadDevices() {
    try {
      const data = fs.readFileSync('./devices.txt', 'utf8');
      const devices = data.split('\n')
        .filter(line => line.trim())
        .map(line => {
          // Split on first colon only, since MAC addresses contain colons
          const colonIndex = line.indexOf(':');
          const name = line.substring(0, colonIndex).trim();
          const mac = line.substring(colonIndex + 1).trim().toLowerCase();
          return { 
            name: name, 
            mac: mac
          };
        })
        .filter(device => device.name && device.mac);
      
      logger.info(`Loaded ${devices.length} devices for presence checking:`, devices);
      return devices;
    } catch (error) {
      logger.error('Failed to load devices.txt', { error: error.message });
      return [];
    }
  }

  async checkPresence() {
    return new Promise((resolve, reject) => {
      // Try different interfaces in order of preference
      const interfaces = ['wlan0', 'wlan1', 'eth0'];
      let currentInterface = 0;
      
      const tryScan = () => {
        if (currentInterface >= interfaces.length) {
          reject(new Error('No suitable network interface found'));
          return;
        }
        
        const interfaceName = interfaces[currentInterface];
        const command = `arp-scan --localnet -I ${interfaceName}`;
        
        logger.info(`Trying arp-scan with interface: ${interfaceName}`);
        
        exec(command, (error, stdout, stderr) => {
          if (error) {
            logger.warn(`arp-scan failed with ${interfaceName}`, { error: error.message, stderr });
            currentInterface++;
            tryScan(); // Try next interface
            return;
          }

          const foundMACs = this.parseArpScanOutput(stdout);
          logger.info(`Found ${foundMACs.length} MAC addresses on ${interfaceName}:`, foundMACs);
          logger.info(`Looking for devices:`, this.devices.map(d => d.mac));
          
          const presentDevices = this.devices.filter(device => {
            const deviceMac = device.mac.toLowerCase();
            const isPresent = foundMACs.includes(deviceMac);
            logger.info(`Checking ${device.name}: ${deviceMac} - ${isPresent ? 'FOUND' : 'NOT FOUND'}`);
            return isPresent;
          });
          const absentDevices = this.devices.filter(device => 
            !foundMACs.includes(device.mac.toLowerCase())
          );

          logger.info(`Presence check: ${presentDevices.length}/${this.devices.length} devices home`);
          logger.info(`Present devices:`, presentDevices.map(d => d.name));
          logger.info(`Absent devices:`, absentDevices.map(d => d.name));
          
          resolve({
            present: presentDevices,
            absent: absentDevices,
            total: this.devices.length,
            found: presentDevices.length,
            interface: interfaceName,
            allFoundMACs: foundMACs
          });
        });
      };
      
      tryScan();
    });
  }

  parseArpScanOutput(output) {
    const macs = [];
    const lines = output.split('\n');
    
    lines.forEach(line => {
      // Look for MAC address pattern (xx:xx:xx:xx:xx:xx or xx-xx-xx-xx-xx-xx)
      const macMatch = line.match(/([0-9a-fA-F]{2}[:-][0-9a-fA-F]{2}[:-][0-9a-fA-F]{2}[:-][0-9a-fA-F]{2}[:-][0-9a-fA-F]{2}[:-][0-9a-fA-F]{2})/);
      if (macMatch) {
        // Normalize to lowercase with colons
        const mac = macMatch[1].toLowerCase().replace(/-/g, ':');
        macs.push(mac);
      }
    });

    return macs;
  }
}

module.exports = MACPresenceChecker;
