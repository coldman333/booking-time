import { getTrackerConfig } from './config'
import { utmKeys } from './leadSource'

/**
 * Runs in the browser before anything is sent: keeps only utm_* in addresses, drops the hash,
 * and stays silent on team pages reached without a full page load.
 */
export const beforeSendScript = `window.booktimeBeforeSend = function (type, payload) {
  var allowed = ${JSON.stringify(utmKeys)};
  function clean(value) {
    if (!value) return value;
    try {
      var url = new URL(value, window.location.origin);
      var query = new URLSearchParams();
      allowed.forEach(function (key) {
        var item = url.searchParams.get(key);
        if (item && item.indexOf('@') < 0) query.set(key, item.slice(0, 100));
      });
      var path = url.pathname + (query.size ? '?' + query : '');
      return value.charAt(0) === '/' ? path : url.origin + path;
    } catch (error) {
      return '';
    }
  }
  if (!payload || /^\\/((uk|en)\\/)?(workspace|admin)(\\/|$)/.test(window.location.pathname)) return null;
  return Object.assign({}, payload, { url: clean(payload.url), referrer: clean(payload.referrer) });
};`

/** Deferred, so the handler above always exists before the tracker starts. */
export function Tracker() {
  const config = getTrackerConfig()
  if (!config) return null
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: beforeSendScript }} />
      <script
        defer
        src={config.src}
        data-website-id={config.websiteId}
        data-before-send="booktimeBeforeSend"
        data-exclude-hash="true"
      />
    </>
  )
}
