import { onCLS, onINP, onLCP, onFCP, onTTFB, Metric } from 'web-vitals';

function send(metric: Metric) {
  try {
    // No console output in production; keep non-blocking telemetry hook point.
    void metric;
  } catch {
    // ignore
  }
}

export function initWebVitals() {
  onCLS(send);
  onINP(send);
  onLCP(send);
  onFCP(send);
  onTTFB(send);
}

export default initWebVitals;
