import { ALLOWLIST, BRANDS } from "./brands.ts";
import { parse } from "tldts";

export type Verdict = "SAFE" | "SUSPICIOUS" | "HIGH RISK";

export interface AnalysisCheck {
  name: string;
  passed: boolean;
  points: number;
  explanation: string;
}

export interface UrlAnalysisResult {
  url: string;
  domain: string | null;
  eTLDPlus1: string | null;
  score: number;
  verdict: Verdict;
  checks: AnalysisCheck[];
}

const ALLOWLIST_DOMAINS = new Set<string>(ALLOWLIST);

const BRAND_REFERENCES = BRANDS.map((brand) => {
  const parsedDomains = brand.domains.map((domain) => parse(domain));

  return {
    domains: parsedDomains.flatMap((parsed) =>
      parsed.domain ? [parsed.domain] : [],
    ),
    nameParts: Array.from(
      new Set([
        brand.name.replace(/[^a-z0-9]/gi, "").toLowerCase(),
        ...parsedDomains.flatMap((parsed) =>
          parsed.domainWithoutSuffix ? [parsed.domainWithoutSuffix] : [],
        ),
      ]),
    ),
    primaryDomain: brand.domains[0],
  };
});

function normalizeHomoglyphs(domain: string): string {
  const cyrillicToAscii: Record<string, string> = {
    а: "a",
    о: "o",
    р: "p",
    с: "c",
    х: "x",
  };

  return domain
    .toLowerCase()
    .replace(/[аорсх]/g, (character) => cyrillicToAscii[character] ?? character)
    .replace(/rn/g, "m")
    .replace(/0/g, "o")
    .replace(/1/g, "l");
}

function levenshtein(a: string, b: string): number {
  const distances = Array.from({ length: b.length + 1 }, (_, index) => index);

  for (let row = 1; row <= a.length; row += 1) {
    let previousDiagonal = distances[0];
    distances[0] = row;

    for (let column = 1; column <= b.length; column += 1) {
      const previousRow = distances[column];
      const substitutionCost = a[row - 1] === b[column - 1] ? 0 : 1;

      distances[column] = Math.min(
        distances[column] + 1,
        distances[column - 1] + 1,
        previousDiagonal + substitutionCost,
      );
      previousDiagonal = previousRow;
    }
  }

  return distances[b.length];
}

function getVerdict(score: number, checks: AnalysisCheck[]): Verdict {
  const hasBrandImpersonation = checks.some((check) =>
    [
      "Subdomain Spoof",
      "Homoglyph / Lookalike Impersonation",
      "Typosquat / Lookalike",
    ].includes(check.name),
  );

  if (score >= 70 || hasBrandImpersonation) {
    return "HIGH RISK";
  }
  if (score >= 30) {
    return "SUSPICIOUS";
  }
  return "SAFE";
}

export function analyzeUrl(inputUrl: string): UrlAnalysisResult {
  const parsedUrl = parse(inputUrl, { extractHostname: true });
  const domain = parsedUrl.hostname ?? parsedUrl.domain;
  const eTLDPlus1 = parsedUrl.domain;

  if (!domain || (!eTLDPlus1 && !parsedUrl.isIp)) {
    return {
      url: inputUrl,
      domain: domain ?? null,
      eTLDPlus1: eTLDPlus1 ?? null,
      score: 0,
      verdict: "SAFE",
      checks: [
        {
          name: "Parse",
          passed: false,
          points: 0,
          explanation: "Could not extract a valid registrable domain from this URL.",
        },
      ],
    };
  }

  const checks: AnalysisCheck[] = [];
  const normalizedDomainName = parsedUrl.domainWithoutSuffix
    ? normalizeHomoglyphs(parsedUrl.domainWithoutSuffix)
    : "";
  let exactMatch: { name: string; domain: string } | undefined;
  let closestMatch:
    | { name: string; domain: string; distance: number }
    | undefined;

  if (normalizedDomainName) {
    for (const brand of BRAND_REFERENCES) {
      const isThisBrandDomain = eTLDPlus1
        ? brand.domains.includes(eTLDPlus1)
        : false;

      for (const brandNamePart of brand.nameParts) {
        const normalizedBrandName = normalizeHomoglyphs(brandNamePart);
        const distance = levenshtein(normalizedDomainName, normalizedBrandName);

        if (distance === 0 && !isThisBrandDomain && !exactMatch) {
          exactMatch = {
            name: normalizedBrandName,
            domain: brand.primaryDomain,
          };
        } else if (
          distance >= 1 &&
          distance <= 2 &&
          !isThisBrandDomain &&
          (!closestMatch || distance < closestMatch.distance)
        ) {
          closestMatch = {
            name: normalizedBrandName,
            domain: brand.primaryDomain,
            distance,
          };
        }
      }
    }
  }

  const normalizedSubdomain = parsedUrl.subdomain
    ? normalizeHomoglyphs(parsedUrl.subdomain)
    : "";
  let subdomainMatch: { name: string; domain: string } | undefined;
  if (normalizedSubdomain && eTLDPlus1) {
    for (const brand of BRAND_REFERENCES) {
      if (brand.domains.includes(eTLDPlus1)) {
        continue;
      }

      const matchedName = brand.nameParts.find((namePart) =>
        normalizedSubdomain.includes(normalizeHomoglyphs(namePart)),
      );
      if (matchedName) {
        subdomainMatch = {
          name: normalizeHomoglyphs(matchedName),
          domain: brand.primaryDomain,
        };
        break;
      }
    }
  }

  const isAllowlisted = eTLDPlus1
    ? ALLOWLIST_DOMAINS.has(eTLDPlus1)
    : false;
  if (!isAllowlisted) {
    if (exactMatch) {
      checks.push({
        name: "Homoglyph / Lookalike Impersonation",
        passed: false,
        points: 35,
        explanation: `${parsedUrl.domainWithoutSuffix} normalizes to ${exactMatch.name}, but real domain is ${eTLDPlus1}, not ${exactMatch.domain}.`,
      });
    } else if (closestMatch) {
      checks.push({
        name: "Typosquat / Lookalike",
        passed: false,
        points: 35,
        explanation: `${normalizedDomainName} is ${closestMatch.distance} edit${closestMatch.distance === 1 ? "" : "s"} away from ${closestMatch.name}`,
      });
    }

    if (subdomainMatch) {
      checks.push({
        name: "Subdomain Spoof",
        passed: false,
        points: 35,
        explanation: `Subdomain contains ${subdomainMatch.name} but real domain is ${eTLDPlus1}, not ${subdomainMatch.domain}.`,
      });
    }
  }

  const hasUserinfoMarker = inputUrl.includes("@");
  checks.push({
    name: "Userinfo trick",
    passed: !hasUserinfoMarker,
    points: hasUserinfoMarker ? 30 : 0,
    explanation: hasUserinfoMarker
      ? `Text before @ is ignored; this URL goes to ${domain}.`
      : "No @ userinfo marker found.",
  });

  checks.push({
    name: "IP address host",
    passed: !parsedUrl.isIp,
    points: parsedUrl.isIp ? 30 : 0,
    explanation: parsedUrl.isIp
      ? "Uses an IP address instead of a domain."
      : "Host is not an IP address.",
  });

  const usesHttp = /^http:\/\//i.test(inputUrl);
  checks.push({
    name: "Unencrypted HTTP",
    passed: !usesHttp,
    points: usesHttp ? 25 : 0,
    explanation: usesHttp
      ? "Uses http:// instead of https://."
      : "Does not use unencrypted HTTP.",
  });

  const subdomainCount = parsedUrl.subdomain
    ? parsedUrl.subdomain.split(".").filter(Boolean).length
    : 0;
  const hasTooManySubdomains = subdomainCount > 3;
  checks.push({
    name: "Too many subdomains",
    passed: !hasTooManySubdomains,
    points: hasTooManySubdomains ? 20 : 0,
    explanation: hasTooManySubdomains
      ? "Too many subdomains."
      : "Subdomain count is within the limit.",
  });

  const isLongUrl = inputUrl.length > 75;
  checks.push({
    name: "Long URL",
    passed: !isLongUrl,
    points: isLongUrl ? 10 : 0,
    explanation: isLongUrl
      ? "URL is longer than 75 characters."
      : "URL length is within 75 characters.",
  });

  const percentEncodingCount = inputUrl.match(/%[0-9a-f]{2}/gi)?.length ?? 0;
  const hasExcessiveEncoding = percentEncodingCount > 3;
  checks.push({
    name: "Excessive percent-encoding",
    passed: !hasExcessiveEncoding,
    points: hasExcessiveEncoding ? 15 : 0,
    explanation: hasExcessiveEncoding
      ? `Contains ${percentEncodingCount} percent-encoded sequences.`
      : "Percent-encoding is within the limit.",
  });

  const score = Math.min(
    100,
    checks.reduce((total, check) => total + check.points, 0),
  );

  return {
    url: inputUrl,
    domain,
    eTLDPlus1: eTLDPlus1 ?? null,
    score,
    verdict: getVerdict(score, checks),
    checks,
  };
}
