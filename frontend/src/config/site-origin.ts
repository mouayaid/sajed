const originFormat = /^https?:\/\/(?:\[[0-9a-f:.]+\]|[^:/?#@\\\s[\]]+)(?::\d+)?\/?$/i;
const hostnameLabel = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i;

export function parseSiteOrigin(value: string | undefined): URL | undefined {
  if (value === undefined || value === "") return undefined;

  // Check the input before URL parsing can normalize paths, empty delimiters, or credentials.
  const url = originFormat.test(value) ? URL.parse(value) : null;
  const hostname = url?.hostname.replace(/\.$/, "");
  const validHostname = hostname?.startsWith("[") ||
    (hostname && hostname.length <= 253 && hostname.split(".").every((label) => hostnameLabel.test(label)));
  if (!url || !validHostname) {
    throw new Error("SAJED_SITE_URL must be an absolute HTTP(S) origin, such as https://shop.example, with no path, query, fragment, or credentials. A trailing slash is allowed.");
  }

  return url;
}
