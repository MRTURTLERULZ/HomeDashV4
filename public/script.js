async function fetchJSON(url, opts) {
  console.log('Fetching:', url, opts);
  const res = await fetch(url, { headers: { 'Content-Type': 'application/json' }, ...opts });
  console.log('Response status:', res.status, res.statusText);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = await res.json();
  console.log('Response data:', data);
  return data;
}

function deviceCard(device) {
  const el = document.createElement('div');
  el.className = 'card';
  el.innerHTML = `
    <h3>${device.name}</h3>
    <div class="controls">
      <div class="control-row">
        <div class="state-indicator">
          <div class="status ${device.status?.power ? 'on' : 'off'}"></div>
          <span>${device.status?.power ? 'ON' : 'OFF'}</span>
        </div>
        <div class="power-toggle">
          <input type="checkbox" class="powerToggle" ${device.status?.power ? 'checked' : ''}>
        </div>
      </div>
      
      <div class="slider-control">
        <label>Bri</label>
        <input type="range" min="0" max="1000" step="1" class="brightness" value="${device.status?.brightness ?? 0}">
      </div>
      
      <div class="control-row">
        <div class="mode-toggle">
          <button class="mode-btn" data-mode="white">White</button>
          <button class="mode-btn" data-mode="color">Color</button>
        </div>
      </div>
      
      <div class="color-control" style="margin-top: 8px;">
        <label>Color</label>
        <input type="color" class="color" value="${device.status?.color ?? '#ffffff'}">
      </div>
      
      <div class="color-presets" style="margin-top: 8px;">
        <div class="preset-row">
          <button class="color-preset" data-color="#ffffff" title="White">
            <div class="preset-color" style="background: #ffffff"></div>
          </button>
          <button class="color-preset" data-color="#ff0000" title="Red">
            <div class="preset-color" style="background: #ff0000"></div>
          </button>
          <button class="color-preset" data-color="#00ff00" title="Green">
            <div class="preset-color" style="background: #00ff00"></div>
          </button>
          <button class="color-preset" data-color="#0000ff" title="Blue">
            <div class="preset-color" style="background: #0000ff"></div>
          </button>
          <button class="color-preset" data-color="#ffff00" title="Yellow">
            <div class="preset-color" style="background: #ffff00"></div>
          </button>
        </div>
        <div class="preset-row">
          <button class="color-preset" data-color="#ff00ff" title="Magenta">
            <div class="preset-color" style="background: #ff00ff"></div>
          </button>
          <button class="color-preset" data-color="#00ffff" title="Cyan">
            <div class="preset-color" style="background: #00ffff"></div>
          </button>
          <button class="color-preset" data-color="#ffa500" title="Orange">
            <div class="preset-color" style="background: #ffa500"></div>
          </button>
          <button class="color-preset" data-color="#ff69b4" title="Hot Pink">
            <div class="preset-color" style="background: #ff69b4"></div>
          </button>
          <button class="color-preset" data-color="#32cd32" title="Lime">
            <div class="preset-color" style="background: #32cd32"></div>
          </button>
          <button class="color-preset rainbow" data-color="rainbow" title="Rainbow Cycle">
            <div class="preset-color rainbow-icon">🌈</div>
          </button>
        </div>
      </div>
      
      <div class="status-text"></div>
    </div>
  `;
  return el;
}

function updateStatus(el, text) {
  el.querySelector('.status-text').textContent = text;
}

async function loadDevices() {
  try {
    console.log('Loading devices...');
    const list = await fetchJSON('/api/devices');
    console.log('Devices loaded:', list);
    const container = document.getElementById('devices');
    
    // Clear only device cards, preserve presence card
    const deviceCards = container.querySelectorAll('.card:not(.presence-card)');
    deviceCards.forEach(card => card.remove());
    
    if (!list.devices || list.devices.length === 0) {
      console.log('No devices found');
      const noDevicesMsg = document.createElement('p');
      noDevicesMsg.textContent = 'No devices configured';
      container.insertBefore(noDevicesMsg, container.querySelector('.presence-card'));
      return;
    }
    
    for (const d of list.devices) {
      console.log('Creating card for device:', d);
      const card = deviceCard(d);
      container.appendChild(card);
      attachHandlers(card, d);
      // fetch and reconcile status
      try {
        const res = await fetchJSON(`/api/devices/${d.id}/status`);
        reconcile(card, res.status);
        updateStatus(card, `Loaded via ${res.source} in ${res.ms}ms`);
      } catch (e) {
        console.error('Failed to load status for device', d.id, e);
        updateStatus(card, `Failed to load status: ${e.message}`);
      }
    }
  } catch (e) {
    console.error('Failed to load devices:', e);
    const container = document.getElementById('devices');
    container.innerHTML = `<p>Error loading devices: ${e.message}</p>`;
  }
}

function reconcile(card, status) {
  // Don't reconcile if there was a recent successful command
  const lastCommandTime = card.dataset.lastCommandTime;
  if (lastCommandTime && Date.now() - parseInt(lastCommandTime) < 5000) {
    console.log('Skipping reconcile - recent command within 5 seconds');
    return;
  }
  
  const powerToggle = card.querySelector('.powerToggle');
  const statusDot = card.querySelector('.state-indicator .status');
  const statusText = card.querySelector('.state-indicator span');
  const bright = card.querySelector('.brightness');
  const color = card.querySelector('.color');
  const modeBtns = card.querySelectorAll('.mode-btn');
  
  if (powerToggle) powerToggle.checked = !!status.power;
  if (statusDot) statusDot.className = `status ${status.power ? 'on' : 'off'}`;
  if (statusText) statusText.textContent = status.power ? 'ON' : 'OFF';
  if (bright) bright.value = status.brightness ?? 0;
  if (color && status.color) color.value = status.color;
  
  // Update mode button states
  if (modeBtns.length > 0) {
    const currentMode = status.workMode || 'white';
    modeBtns.forEach(btn => {
      btn.classList.toggle('active', btn.dataset.mode === currentMode);
    });
  }
}

function attachHandlers(card, device) {
  const id = device.id;
  const powerToggle = card.querySelector('.powerToggle');
  const statusDot = card.querySelector('.state-indicator .status');
  const statusText = card.querySelector('.state-indicator span');
  const bright = card.querySelector('.brightness');
  const color = card.querySelector('.color');
  const modeBtns = card.querySelectorAll('.mode-btn');
  const colorPresets = card.querySelectorAll('.color-preset');

  // Color memory system
  let lastUsedColor = null;
  let rainbowInterval = null;

  // Initialize lastUsedColor from current device status
  lastUsedColor = device.status?.color || '#ffffff';

  // Rainbow cycling function
  function startRainbowCycle() {
    if (rainbowInterval) {
      clearInterval(rainbowInterval);
      console.log('Cleared existing rainbow interval');
    }
    
    // Smooth rainbow spectrum with 50 colors for gradual transition
    const rainbowColors = [
      '#ff0000', '#ff0a00', '#ff1400', '#ff1e00', '#ff2800', '#ff3200', '#ff3c00', '#ff4600', '#ff5000', '#ff5a00', // Red to Orange
      '#ff6400', '#ff6e00', '#ff7800', '#ff8200', '#ff8c00', '#ff9600', '#ffa000', '#ffaa00', '#ffb400', '#ffbe00', // Orange to Yellow
      '#ffc800', '#ffd200', '#ffdc00', '#ffe600', '#fff000', '#fffa00', '#ffff00', '#f5ff00', '#ebff00', '#e1ff00', // Yellow to Green-Yellow
      '#d7ff00', '#cdff00', '#c3ff00', '#b9ff00', '#afff00', '#a5ff00', '#9bff00', '#91ff00', '#87ff00', '#7dff00', // Green-Yellow to Green
      '#73ff00', '#69ff00', '#5fff00', '#55ff00', '#4bff00', '#41ff00', '#37ff00', '#2dff00', '#23ff00', '#19ff00', // Green to Cyan-Green
      '#0fff00', '#05ff00', '#00ff05', '#00ff0f', '#00ff19', '#00ff23', '#00ff2d', '#00ff37', '#00ff41', '#00ff4b', // Cyan-Green to Cyan
      '#00ff55', '#00ff5f', '#00ff69', '#00ff73', '#00ff7d', '#00ff87', '#00ff91', '#00ff9b', '#00ffa5', '#00ffaf', // Cyan to Blue-Cyan
      '#00ffb9', '#00ffc3', '#00ffcd', '#00ffd7', '#00ffe1', '#00ffeb', '#00fff5', '#00ffff', '#00f5ff', '#00ebff', // Blue-Cyan to Blue
      '#00e1ff', '#00d7ff', '#00cdff', '#00c3ff', '#00b9ff', '#00afff', '#00a5ff', '#009bff', '#0091ff', '#0087ff', // Blue to Purple-Blue
      '#007dff', '#0073ff', '#0069ff', '#005fff', '#0055ff', '#004bff', '#0041ff', '#0037ff', '#002dff', '#0023ff', // Purple-Blue to Purple
      '#0019ff', '#000fff', '#0005ff', '#0a00ff', '#1400ff', '#1e00ff', '#2800ff', '#3200ff', '#3c00ff', '#4600ff', // Purple to Magenta
      '#5000ff', '#5a00ff', '#6400ff', '#6e00ff', '#7800ff', '#8200ff', '#8c00ff', '#9600ff', '#a000ff', '#aa00ff', // Magenta to Pink
      '#b400ff', '#be00ff', '#c800ff', '#d200ff', '#dc00ff', '#e600ff', '#f000ff', '#fa00ff', '#ff00ff', '#ff00f5', // Pink to Red-Pink
      '#ff00eb', '#ff00e1', '#ff00d7', '#ff00cd', '#ff00c3', '#ff00b9', '#ff00af', '#ff00a5', '#ff009b', '#ff0091', // Red-Pink to Red
      '#ff0087', '#ff007d', '#ff0073', '#ff0069', '#ff005f', '#ff0055', '#ff004b', '#ff0041', '#ff0037', '#ff002d', // Red-Pink to Red
      '#ff0023', '#ff0019', '#ff000f', '#ff0005', '#ff0000'  // Back to Red
    ];
    
    let currentIndex = 0;
    let consecutiveFailures = 0;
    const maxFailures = 5; // Stop rainbow after 5 consecutive failures
    
    rainbowInterval = setInterval(async () => {
      const rainbowColor = rainbowColors[currentIndex];
      
      // Update color picker UI
      if (color) color.value = rainbowColor;
      
      try {
        // Add timeout to prevent hanging requests
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 10000); // 10 second timeout
        
        const res = await fetchJSON(`/api/devices/${id}/color`, { 
          method: 'POST', 
          body: JSON.stringify({ hex: rainbowColor }),
          signal: controller.signal
        });
        
        clearTimeout(timeoutId);
        updateStatus(card, `Rainbow cycle: ${rainbowColor} via ${res.source} in ${res.ms}ms`);
        consecutiveFailures = 0; // Reset failure counter on success
        
      } catch (e) {
        consecutiveFailures++;
        console.log(`Rainbow color failed (${consecutiveFailures}/${maxFailures}): ${e.message}`);
        
        // Stop rainbow cycle if too many failures
        if (consecutiveFailures >= maxFailures) {
          console.log('Too many rainbow failures, stopping cycle');
          stopRainbowCycle();
          updateStatus(card, `Rainbow stopped due to ${consecutiveFailures} consecutive failures`);
          
          // Remove active state from rainbow button
          const rainbowPreset = card.querySelector('.color-preset[data-color="rainbow"]');
          if (rainbowPreset) rainbowPreset.classList.remove('active');
          
          return;
        }
        
        updateStatus(card, `Rainbow failed (${consecutiveFailures}/${maxFailures}): ${e.message}`);
      }
      
      currentIndex = (currentIndex + 1) % rainbowColors.length;
    }, 500); // Increased interval to 500ms to reduce API pressure
  }

  function stopRainbowCycle() {
    if (rainbowInterval) {
      clearInterval(rainbowInterval);
      rainbowInterval = null;
      console.log('Rainbow cycle stopped');
    }
  }

  powerToggle.addEventListener('change', async () => {
    const desired = powerToggle.checked;
    
    // Stop rainbow cycling if turning off
    if (!desired) {
      stopRainbowCycle();
    }
    
    // optimistic
    if (statusDot) statusDot.className = `status ${desired ? 'on' : 'off'}`;
    if (statusText) statusText.textContent = desired ? 'ON' : 'OFF';
    try {
      const res = await fetchJSON(`/api/devices/${id}/power`, { method: 'POST', body: JSON.stringify({ power: desired }) });
      updateStatus(card, `Power via ${res.source} in ${res.ms}ms`);
      // Mark successful command timestamp to prevent reconciliation for 5 seconds
      card.dataset.lastCommandTime = Date.now();
    } catch (e) {
      updateStatus(card, `Power failed: ${e.message}`);
    }
  });

  bright.addEventListener('change', async () => {
    const v = Number(bright.value);
    try {
      const res = await fetchJSON(`/api/devices/${id}/brightness`, { method: 'POST', body: JSON.stringify({ value: v }) });
      updateStatus(card, `Brightness via ${res.source} in ${res.ms}ms`);
      // Mark successful command timestamp to prevent reconciliation for 5 seconds
      card.dataset.lastCommandTime = Date.now();
    } catch (e) { 
      updateStatus(card, `Brightness failed: ${e.message}`);
    }
  });

  color.addEventListener('change', async () => {
    const hex = color.value;
    // Save to color memory
    lastUsedColor = hex;
    try {
      const res = await fetchJSON(`/api/devices/${id}/color`, { method: 'POST', body: JSON.stringify({ hex }) });
      updateStatus(card, `Color via ${res.source} in ${res.ms}ms`);
      // Mark successful command timestamp to prevent reconciliation for 5 seconds
      card.dataset.lastCommandTime = Date.now();
    } catch (e) { 
      updateStatus(card, `Color failed: ${e.message}`);
    }
  });

  // Mode button handlers
  modeBtns.forEach(btn => {
    btn.addEventListener('click', async () => {
      const mode = btn.dataset.mode;
      
      // Update UI optimistically
      modeBtns.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      
      try {
        const res = await fetchJSON(`/api/devices/${id}/mode`, { 
          method: 'POST', 
          body: JSON.stringify({ workMode: mode }) 
        });
        updateStatus(card, `Mode set to ${mode} via ${res.source} in ${res.ms}ms`);
        
        // If switching to color mode, automatically apply the last used color
        if (mode === 'color' && lastUsedColor) {
          try {
            const colorRes = await fetchJSON(`/api/devices/${id}/color`, { 
              method: 'POST', 
              body: JSON.stringify({ hex: lastUsedColor }) 
            });
            updateStatus(card, `Mode + Color restored via ${colorRes.source} in ${Math.max(res.ms, colorRes.ms)}ms`);
          } catch (colorErr) {
            updateStatus(card, `Mode set to ${mode} via ${res.source} in ${res.ms}ms (color restore failed)`);
          }
        }
        
        // Mark successful command timestamp to prevent reconciliation for 5 seconds
        card.dataset.lastCommandTime = Date.now();
      } catch (e) {
        updateStatus(card, `Mode change failed: ${e.message}`);
        // Revert UI
        modeBtns.forEach(b => {
          b.classList.toggle('active', b.dataset.mode === 'white');
        });
      }
    });
  });

  // Color preset button handlers
  colorPresets.forEach(preset => {
    preset.addEventListener('click', async () => {
      const hex = preset.dataset.color;
      
      // Handle rainbow cycling
      if (hex === 'rainbow') {
        // Check if rainbow is already active (toggle behavior)
        if (preset.classList.contains('active')) {
          // Stop rainbow cycle
          stopRainbowCycle();
          preset.classList.remove('active');
          updateStatus(card, 'Rainbow cycle stopped');
          return;
        }
        
        // Stop any existing rainbow cycle first
        stopRainbowCycle();
        
        // Remove active state from all other presets
        colorPresets.forEach(p => {
          p.classList.remove('active');
        });
        
        // Update mode buttons optimistically to color mode
        modeBtns.forEach(btn => btn.classList.remove('active'));
        const colorModeBtn = card.querySelector('.mode-btn[data-mode="color"]');
        if (colorModeBtn) colorModeBtn.classList.add('active');
        
        // Add active state to rainbow button
        preset.classList.add('active');
        
        try {
          // Switch to color mode first
          const modeRes = await fetchJSON(`/api/devices/${id}/mode`, { 
            method: 'POST', 
            body: JSON.stringify({ workMode: 'colour' }) 
          });
          updateStatus(card, `Rainbow mode started via ${modeRes.source} in ${modeRes.ms}ms`);
          
          // Start rainbow cycling
          startRainbowCycle();
          
          // Mark successful command timestamp to prevent reconciliation for 5 seconds
          card.dataset.lastCommandTime = Date.now();
        } catch (e) {
          updateStatus(card, `Rainbow activation failed: ${e.message}`);
          // Revert UI on error
          preset.classList.remove('active');
          stopRainbowCycle();
        }
        return;
      }
      
      // Stop rainbow cycling for other colors
      stopRainbowCycle();
      
      // Remove active state from rainbow button
      const rainbowBtn = card.querySelector('.color-preset.rainbow');
      if (rainbowBtn) rainbowBtn.classList.remove('active');
      
      // Update color picker UI optimistically
      if (color) color.value = hex;
      
      // Special handling for white - switch to white mode instead of color mode
      if (hex === '#ffffff') {
        // Update mode buttons optimistically
        modeBtns.forEach(btn => btn.classList.remove('active'));
        const whiteModeBtn = card.querySelector('.mode-btn[data-mode="white"]');
        if (whiteModeBtn) whiteModeBtn.classList.add('active');
        
        try {
          const res = await fetchJSON(`/api/devices/${id}/mode`, { 
            method: 'POST', 
            body: JSON.stringify({ workMode: 'white' }) 
          });
          updateStatus(card, `White mode via ${res.source} in ${res.ms}ms`);
          // Mark successful command timestamp to prevent reconciliation for 5 seconds
          card.dataset.lastCommandTime = Date.now();
        } catch (e) {
          updateStatus(card, `White mode failed: ${e.message}`);
          // Revert UI on error
          modeBtns.forEach(btn => {
            btn.classList.toggle('active', btn.dataset.mode === 'white');
          });
        }
      } else {
        // For non-white colors, use color mode
        // Remove active state from all color presets
        colorPresets.forEach(p => p.classList.remove('active'));
        // Add active state to current preset
        preset.classList.add('active');
        
        // Update mode buttons optimistically
        modeBtns.forEach(btn => btn.classList.remove('active'));
        const colorModeBtn = card.querySelector('.mode-btn[data-mode="color"]');
        if (colorModeBtn) colorModeBtn.classList.add('active');
        
        // Save to color memory
        lastUsedColor = hex;
        
        try {
          const res = await fetchJSON(`/api/devices/${id}/color`, { 
            method: 'POST', 
            body: JSON.stringify({ hex }) 
          });
          updateStatus(card, `Color preset: ${hex} via ${res.source} in ${res.ms}ms`);
          // Mark successful command timestamp to prevent reconciliation for 5 seconds
          card.dataset.lastCommandTime = Date.now();
        } catch (e) {
          updateStatus(card, `Color preset failed: ${e.message}`);
          // Revert UI on error
          if (color) color.value = lastUsedColor || '#ffffff';
          modeBtns.forEach(btn => {
            btn.classList.toggle('active', btn.dataset.mode === 'white');
          });
        }
      }
    });
  });
}

loadDevices();

// Auto-refresh device status every 10 seconds to sync with Alexa/other controllers
setInterval(async () => {
  try {
    const response = await fetchJSON('/api/devices/refresh');
    const container = document.getElementById('devices');
    const deviceCards = container.querySelectorAll('.card:not(.presence-card)');
    
    if (response && response.devices && Array.isArray(response.devices)) {
      response.devices.forEach((device, index) => {
        const card = deviceCards[index];
        if (card) {
          reconcile(card, device.status);
          updateStatus(card, `Auto-refresh: ${device.source} in ${device.ms}ms`);
        }
      });
    }
  } catch (e) {
    console.log('Auto-refresh failed:', e.message);
  }
}, 10000); // Check every 10 seconds

// MAC presence checking functionality
async function checkPresence() {
  const btn = document.getElementById('check-presence-btn');
  const status = document.getElementById('presence-status');
  const lists = document.getElementById('presence-lists');
  
  btn.disabled = true;
  status.textContent = 'Starting live scan...';
  lists.innerHTML = '<div class="scanning-indicator">🔄 Live scanning - results will appear as devices are found...</div>';
  
  try {
    // Use Server-Sent Events for live updates
    const eventSource = new EventSource('/api/presence/scan-live');
    
    eventSource.onmessage = function(event) {
      const data = JSON.parse(event.data);
      
      switch (data.type) {
        case 'start':
          status.textContent = data.message;
          lists.innerHTML = `
            <div class="scanning-indicator">🔄 ${data.message}</div>
            <div class="scan-progress">
              <div class="progress-bar">
                <div class="progress-fill" style="width: 0%"></div>
              </div>
              <div class="progress-text">Scan 0/${data.scanCount}</div>
            </div>
            <div class="live-results">
              <div class="presence-list">
                <h4>🏠 Home (0)</h4>
                <ul id="live-home-list"></ul>
              </div>
              <div class="presence-list">
                <h4>🚪 Away (${data.devices.length})</h4>
                <ul id="live-away-list">${data.devices.map(d => `<li>${d}</li>`).join('')}</ul>
              </div>
            </div>
          `;
          break;
          
        case 'interface':
          status.textContent = `Using interface: ${data.interface}`;
          break;
          
        case 'scan':
          const progressPercent = (data.scanNumber / data.totalScans) * 100;
          const progressFill = document.querySelector('.progress-fill');
          const progressText = document.querySelector('.progress-text');
          const homeCount = document.querySelector('.presence-list h4');
          const awayCount = document.querySelectorAll('.presence-list h4')[1];
          
          if (progressFill) progressFill.style.width = `${progressPercent}%`;
          if (progressText) progressText.textContent = `Scan ${data.scanNumber}/${data.totalScans}`;
          
          if (data.newlyFound && data.newlyFound.length > 0) {
            // Add newly found devices with animation
            data.newlyFound.forEach(deviceName => {
              const homeList = document.getElementById('live-home-list');
              const awayList = document.getElementById('live-away-list');
              
              // Find the away item by text content
              const awayItems = awayList.querySelectorAll('li');
              let awayItem = null;
              for (let item of awayItems) {
                if (item.textContent.trim() === deviceName) {
                  awayItem = item;
                  break;
                }
              }
              
              if (awayItem) {
                awayItem.remove();
                const newItem = document.createElement('li');
                newItem.textContent = deviceName;
                newItem.className = 'newly-found';
                homeList.appendChild(newItem);
                
                // Remove animation class after a moment
                setTimeout(() => newItem.classList.remove('newly-found'), 2000);
              }
            });
          }
          
          // Update the lists to match current state
          const homeList = document.getElementById('live-home-list');
          const awayList = document.getElementById('live-away-list');
          
          if (homeList && awayList) {
            // Clear existing lists
            homeList.innerHTML = '';
            awayList.innerHTML = '';
            
            // Add present devices to home list
            data.presentDevices.forEach(deviceName => {
              const item = document.createElement('li');
              item.textContent = deviceName;
              homeList.appendChild(item);
            });
            
            // Add absent devices to away list
            data.absentDevices.forEach(deviceName => {
              const item = document.createElement('li');
              item.textContent = deviceName;
              awayList.appendChild(item);
            });
          }
          
          // Update counts
          if (homeCount) homeCount.textContent = `🏠 Home (${data.presentDevices.length})`;
          if (awayCount) awayCount.textContent = `🚪 Away (${data.absentDevices.length})`;
          
          break;
          
        case 'complete':
          status.textContent = `Scan complete: ${data.result.found}/${data.result.total} devices home`;
          lists.innerHTML = `
            <div class="presence-list">
              <h4>🏠 Home (${data.result.present.length})</h4>
              <ul>${data.result.present.map(d => `<li>${d.name}</li>`).join('')}</ul>
            </div>
            <div class="presence-list">
              <h4>🚪 Away (${data.result.absent.length})</h4>
              <ul>${data.result.absent.map(d => `<li>${d.name}</li>`).join('')}</ul>
            </div>
            <div class="scan-info">
              <small>Completed ${data.result.scansPerformed} scans over 10 seconds using ${data.result.interface}</small>
            </div>
          `;
          eventSource.close();
          btn.disabled = false;
          break;
          
        case 'error':
          status.textContent = `Error: ${data.error}`;
          lists.innerHTML = '<div class="error-message">❌ Scan failed. Please try again.</div>';
          eventSource.close();
          btn.disabled = false;
          break;
      }
    };
    
    eventSource.onerror = function(event) {
      status.textContent = 'Connection error';
      lists.innerHTML = '<div class="error-message">❌ Connection lost. Please try again.</div>';
      eventSource.close();
      btn.disabled = false;
    };
    
  } catch (e) {
    status.textContent = `Error: ${e.message}`;
    lists.innerHTML = '<div class="error-message">❌ Scan failed. Please try again.</div>';
    btn.disabled = false;
  }
}

document.addEventListener('DOMContentLoaded', () => {
  const btn = document.getElementById('check-presence-btn');
  if (btn) btn.addEventListener('click', checkPresence);
});
