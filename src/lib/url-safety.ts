// Shared pure helpers live at the repository root so both the web app and the
// MCP API can import the exact same SSRF/XSS validation logic.
export * from '../../shared/url-safety';
