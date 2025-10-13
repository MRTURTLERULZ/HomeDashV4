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
        .filter(line => line.trim() && !line.startsWith('#')) // Skip empty lines and comments
        .map(line => {
          // Split on first colon only, since MAC addresses contain colons
          const colonIndex = line.indexOf(':');
          if (colonIndex === -1) {
            logger.warn(`Invalid device line format: ${line}`);
            return null;
          }
          const name = line.substring(0, colonIndex).trim();
          const mac = line.substring(colonIndex + 1).trim().toLowerCase();
          return { 
            name: name, 
            mac: mac
          };
        })
        .filter(device => device && device.name && device.mac);
      
      if (devices.length === 0) {
        logger.warn('No devices found in devices.txt. Please check the file format.');
        logger.info('Expected format: DeviceName:MAC_ADDRESS (one per line)');
        logger.info('Example: Mahdi:80:96:98:40:3c:86');
      } else {
        logger.info(`Loaded ${devices.length} devices for presence checking:`, devices);
      }
      return devices;
    } catch (error) {
      if (error.code === 'ENOENT') {
        logger.error('devices.txt not found. Please create it from devices.txt.example');
        logger.info('Run: cp devices.txt.example devices.txt');
        logger.info('Then edit devices.txt with your actual device MAC addresses');
      } else {
        logger.error('Failed to load devices.txt', { error: error.message });
      }
      return [];
    }
  }

  async checkPresence() {
    return new Promise(async (resolve, reject) => {
      try {
        // Try different interfaces in order of preference
        const interfaces = ['wlan0', 'wlan1', 'eth0'];
        let workingInterface = null;
        
        // Find a working interface first
        for (const interfaceName of interfaces) {
          try {
            const command = `arp-scan --localnet -I ${interfaceName}`;
            logger.info(`Testing interface: ${interfaceName}`);
            
            await new Promise((resolve, reject) => {
              exec(command, (error, stdout, stderr) => {
                if (error) {
                  logger.warn(`Interface ${interfaceName} failed:`, error.message);
                  reject(error);
                } else {
                  logger.info(`Interface ${interfaceName} working`);
                  workingInterface = interfaceName;
                  resolve();
                }
              });
            });
            break; // Found working interface
          } catch (e) {
            continue; // Try next interface
          }
        }
        
        if (!workingInterface) {
          reject(new Error('No suitable network interface found'));
          return;
        }
        
        logger.info(`Using interface: ${workingInterface}`);
        
        // Run multiple scans over 10 seconds
        const scanCount = 10; // 10 scans over 10 seconds
        const scanInterval = 1000; // 1 second between scans
        const allFoundMACs = new Set();
        const devicePresence = new Map();
        
        // Initialize device presence tracking
        this.devices.forEach(device => {
          devicePresence.set(device.name, false);
        });
        
        logger.info(`Starting ${scanCount} scans over ${scanCount * scanInterval / 1000} seconds`);
        
        for (let i = 0; i < scanCount; i++) {
          try {
            const command = `arp-scan --localnet -I ${workingInterface}`;
            logger.info(`Scan ${i + 1}/${scanCount} starting...`);
            
            const scanResult = await new Promise((resolve, reject) => {
              exec(command, (error, stdout, stderr) => {
                if (error) {
                  reject(error);
                } else {
                  resolve(stdout);
                }
              });
            });
            
            const foundMACs = this.parseArpScanOutput(scanResult);
            logger.info(`Scan ${i + 1}: Found ${foundMACs.length} MAC addresses`);
            
            // Add all found MACs to our set
            foundMACs.forEach(mac => allFoundMACs.add(mac));
            
            // Check which devices are present in this scan
            this.devices.forEach(device => {
              const deviceMac = device.mac.toLowerCase();
              if (foundMACs.includes(deviceMac)) {
                devicePresence.set(device.name, true);
                logger.info(`Scan ${i + 1}: ${device.name} FOUND`);
              }
            });
            
            // Wait before next scan (except for the last one)
            if (i < scanCount - 1) {
              logger.info(`Waiting ${scanInterval / 1000} seconds before next scan...`);
              await new Promise(resolve => setTimeout(resolve, scanInterval));
            }
            
          } catch (error) {
            logger.warn(`Scan ${i + 1} failed:`, error.message);
            // Continue with next scan even if one fails
          }
        }
        
        // Determine final presence based on any detection across all scans
        const presentDevices = this.devices.filter(device => 
          devicePresence.get(device.name)
        );
        const absentDevices = this.devices.filter(device => 
          !devicePresence.get(device.name)
        );
        
        logger.info(`Final results after ${scanCount} scans:`);
        logger.info(`Present devices:`, presentDevices.map(d => d.name));
        logger.info(`Absent devices:`, absentDevices.map(d => d.name));
        logger.info(`Total unique MACs found: ${allFoundMACs.size}`);
        
        resolve({
          present: presentDevices,
          absent: absentDevices,
          total: this.devices.length,
          found: presentDevices.length,
          interface: workingInterface,
          allFoundMACs: Array.from(allFoundMACs),
          scansPerformed: scanCount
        });
        
      } catch (error) {
        logger.error('Presence check failed:', error.message);
        reject(error);
      }
    });
  }

  async checkPresenceLive(onUpdate) {
    return new Promise(async (resolve, reject) => {
      try {
        // Try different interfaces in order of preference
        const interfaces = ['wlan0', 'wlan1', 'eth0'];
        let workingInterface = null;
        
        // Find a working interface first
        for (const interfaceName of interfaces) {
          try {
            const command = `arp-scan --localnet -I ${interfaceName}`;
            logger.info(`Testing interface: ${interfaceName}`);
            
            await new Promise((resolve, reject) => {
              exec(command, (error, stdout, stderr) => {
                if (error) {
                  logger.warn(`Interface ${interfaceName} failed:`, error.message);
                  reject(error);
                } else {
                  logger.info(`Interface ${interfaceName} working`);
                  workingInterface = interfaceName;
                  resolve();
                }
              });
            });
            break; // Found working interface
          } catch (e) {
            continue; // Try next interface
          }
        }
        
        if (!workingInterface) {
          reject(new Error('No suitable network interface found'));
          return;
        }
        
        onUpdate({ type: 'interface', interface: workingInterface });
        
        // Run multiple scans over 10 seconds
        const scanCount = 10; // 10 scans over 10 seconds
        const scanInterval = 1000; // 1 second between scans
        const allFoundMACs = new Set();
        const devicePresence = new Map();
        
        // Initialize device presence tracking
        this.devices.forEach(device => {
          devicePresence.set(device.name, false);
        });
        
        onUpdate({ 
          type: 'start', 
          scanCount, 
          devices: this.devices.map(d => d.name),
          message: `Starting ${scanCount} scans over 10 seconds...`
        });
        
        for (let i = 0; i < scanCount; i++) {
          try {
            const command = `arp-scan --localnet -I ${workingInterface}`;
            
            const scanResult = await new Promise((resolve, reject) => {
              exec(command, (error, stdout, stderr) => {
                if (error) {
                  reject(error);
                } else {
                  resolve(stdout);
                }
              });
            });
            
            const foundMACs = this.parseArpScanOutput(scanResult);
            
            // Add all found MACs to our set
            foundMACs.forEach(mac => allFoundMACs.add(mac));
            
            // Check which devices are present in this scan
            const newlyFound = [];
            this.devices.forEach(device => {
              const deviceMac = device.mac.toLowerCase();
              const wasPresent = devicePresence.get(device.name);
              if (foundMACs.includes(deviceMac) && !wasPresent) {
                devicePresence.set(device.name, true);
                newlyFound.push(device.name);
              }
            });
            
            // Send live update
            const presentDevices = this.devices.filter(device => 
              devicePresence.get(device.name)
            );
            
            onUpdate({
              type: 'scan',
              scanNumber: i + 1,
              totalScans: scanCount,
              foundMACs: foundMACs.length,
              newlyFound,
              presentDevices: presentDevices.map(d => d.name),
              absentDevices: this.devices.filter(d => !devicePresence.get(d.name)).map(d => d.name)
            });
            
            // Wait before next scan (except for the last one)
            if (i < scanCount - 1) {
              await new Promise(resolve => setTimeout(resolve, scanInterval));
            }
            
          } catch (error) {
            logger.warn(`Scan ${i + 1} failed:`, error.message);
            onUpdate({
              type: 'scan',
              scanNumber: i + 1,
              totalScans: scanCount,
              error: error.message
            });
            // Continue with next scan even if one fails
          }
        }
        
        // Determine final presence based on any detection across all scans
        const presentDevices = this.devices.filter(device => 
          devicePresence.get(device.name)
        );
        const absentDevices = this.devices.filter(device => 
          !devicePresence.get(device.name)
        );
        
        const finalResult = {
          present: presentDevices,
          absent: absentDevices,
          total: this.devices.length,
          found: presentDevices.length,
          interface: workingInterface,
          allFoundMACs: Array.from(allFoundMACs),
          scansPerformed: scanCount
        };
        
        resolve(finalResult);
        
      } catch (error) {
        logger.error('Live presence check failed:', error.message);
        reject(error);
      }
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
