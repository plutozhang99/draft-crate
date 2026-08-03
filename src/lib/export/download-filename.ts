export const DEFAULT_EXPORT_FILENAME = "draftcrate-export.zip";

type DispositionParameters = {
  filename?: string;
  extendedFilename?: string;
};

function parseParameters(header: string): DispositionParameters {
  const parameters: DispositionParameters = {};
  const parameterPattern =
    /(?:^|;)\s*(filename\*?)\s*=\s*(?:"((?:\\[\s\S]|[^"\\])*)"\s*|([^;]*?)\s*)(?=;|$)/giu;

  for (const match of header.matchAll(parameterPattern)) {
    const name = match[1].toLowerCase();
    const isQuoted = match[2] !== undefined;
    const value = isQuoted
      ? match[2].replace(/\\([\s\S])/gu, "$1")
      : match[3];
    if (!isQuoted && value.startsWith('"')) continue;

    if (name === "filename*" && parameters.extendedFilename === undefined) {
      parameters.extendedFilename = value;
    } else if (name === "filename" && parameters.filename === undefined) {
      parameters.filename = value;
    }
  }

  return parameters;
}

function decodeExtendedFilename(value: string): string | undefined {
  const firstQuote = value.indexOf("'");
  const secondQuote = value.indexOf("'", firstQuote + 1);
  if (firstQuote <= 0 || secondQuote < 0) return undefined;

  const charset = value.slice(0, firstQuote).toLowerCase();
  if (charset !== "utf-8" && charset !== "utf8") return undefined;

  try {
    return decodeURIComponent(value.slice(secondQuote + 1));
  } catch {
    return undefined;
  }
}

function safeDownloadFilename(value: string | undefined): string | undefined {
  if (!value) return undefined;

  const filename = value.normalize("NFKC").trim();
  if (
    !filename ||
    filename === "." ||
    filename === ".." ||
    /[\/\\\u0000-\u001f\u007f]/u.test(filename)
  ) {
    return undefined;
  }

  return filename;
}

/**
 * Reads an attachment filename without allowing a response header to inject a
 * path or control characters into the browser download name.
 */
export function getExportDownloadFilename(
  contentDisposition: string | null | undefined,
): string {
  if (!contentDisposition) return DEFAULT_EXPORT_FILENAME;

  const parameters = parseParameters(contentDisposition);
  const extended = parameters.extendedFilename === undefined
    ? undefined
    : decodeExtendedFilename(parameters.extendedFilename);

  return (
    safeDownloadFilename(extended) ??
    safeDownloadFilename(parameters.filename) ??
    DEFAULT_EXPORT_FILENAME
  );
}
