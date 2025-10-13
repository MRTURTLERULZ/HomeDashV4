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
          const [name, mac] = line.split(':');
          return { 
            name: name.trim(), 
            mac: mac.trim().toLowerCase() 
          };
        })
        .filter(device => device.name && device.mac);
      
      logger.info(`Loaded ${devices.length} devices for presence checking`);
      return devices;
    } catch (error) {
      logger.error('Failed to load devices.txt', { error: error.message });
      return [];
    }
  }

  async checkPresence() {
    return new Promise((resolve, reject) => {
      // Use wlan0 interface as specified
      const command = 'arp-scan --localnet -I wlan0';
      
      exec(command, (error, stdout, stderr) => {
        if (error) {
          logger.error('arp-scan failed', { error: error.message, stderr });
          reject(error);
          return;
        }

        const foundMACs = this.parseArpScanOutput(stdout);
        const presentDevices = this.devices.filter(device => 
          foundMACs.includes(device.mac.toLowerCase())
        );
        const absentDevices = this.devices.filter(device => 
          !foundMACs.includes(device.mac.toLowerCase())
        );

        logger.info(`Presence check: ${presentDevices.length}/${this.devices.length} devices home`);
        
        resolve({
          present: presentDevices,
          absent: absentDevices,
          total: this.devices.length,
          found: presentDevices.length
        });
      });
    });
  }

  parseArpScanOutput(output) {
    const macs = [];
    const lines = output.split('\n');
    
    lines.forEach(line => {
      // Look for MAC address pattern (xx:xx:xx:xx:xx:xx)
      const macMatch = line.match(/([0-9a-fA-F]{2}:[0-9a-fA-F]{2}:[0-9a-fA-F]{2}:[0-9a-fA-F]{2}:[0-9a-fA-F]{2}:[0-9a-fA-F]{2})/);
      if (macMatch) {
        macs.push(macMatch[1].toLowerCase());
      }
    });

    return macs;
  }
}

module.exports = MACPresenceChecker;
