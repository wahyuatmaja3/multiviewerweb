import { ipcRenderer, webFrame } from 'electron';
import type { GeoSpoofPayload } from '../src/core/types';

function installMainWorldGeoShim(initialGeo: GeoSpoofPayload | null): void {
  const serialized = JSON.stringify(initialGeo);
  const code = `
    (() => {
      if (window.__geopulseInstalled) {
        if (window.__geopulseSetState) {
          window.__geopulseSetState(${serialized});
        }
        return;
      }
      window.__geopulseInstalled = true;
      let state = ${serialized};
      let nextWatchId = 1;
      const watchers = new Map();

      function buildPosition(geo) {
        return {
          coords: {
            latitude: geo.lat,
            longitude: geo.lng,
            accuracy: Math.max(1, geo.accuracyMeters || 25),
            altitude: null,
            altitudeAccuracy: null,
            heading: null,
            speed: null
          },
          timestamp: Date.now()
        };
      }

      window.__geopulseSetState = (next) => {
        state = next;
        if (state && state.enabled) {
          for (const [, cb] of watchers) {
            try { cb(buildPosition(state)); } catch {}
          }
        }
      };

      const origGeo = navigator.geolocation;
      const geoProxy = {
        getCurrentPosition(success, error, options) {
          if (state && state.enabled) {
            setTimeout(() => {
              try { success(buildPosition(state)); } catch {}
            }, 15);
            return;
          }
          if (origGeo && origGeo.getCurrentPosition) {
            return origGeo.getCurrentPosition(success, error, options);
          }
          if (typeof error === 'function') {
            error({ code: 2, message: 'Position unavailable', PERMISSION_DENIED: 1, POSITION_UNAVAILABLE: 2, TIMEOUT: 3 });
          }
        },
        watchPosition(success, error, options) {
          if (state && state.enabled) {
            const id = nextWatchId++;
            watchers.set(id, success);
            setTimeout(() => {
              if (watchers.has(id) && state && state.enabled) {
                try { success(buildPosition(state)); } catch {}
              }
            }, 15);
            return id;
          }
          if (origGeo && origGeo.watchPosition) {
            return origGeo.watchPosition(success, error, options);
          }
          return 0;
        },
        clearWatch(id) {
          if (watchers.has(id)) {
            watchers.delete(id);
            return;
          }
          if (origGeo && origGeo.clearWatch) {
            origGeo.clearWatch(id);
          }
        }
      };

      try {
        Object.defineProperty(navigator, 'geolocation', {
          configurable: true,
          get() { return geoProxy; }
        });
      } catch {}
    })();
  `;

  void webFrame.executeJavaScript(code, true).catch(() => {});
}

const initialGeo = ipcRenderer.sendSync('geo:get-sync') as GeoSpoofPayload | null;
installMainWorldGeoShim(initialGeo);

ipcRenderer.on('geo:update', (_event, geo: GeoSpoofPayload | null) => {
  const code = `if (window.__geopulseSetState) { window.__geopulseSetState(${JSON.stringify(geo)}); }`;
  void webFrame.executeJavaScript(code, true).catch(() => {});
});
