// The VEX document formats the API writes; copy of the API's VexFormat.
/** @public type-sync copy of an API enum: every API value stays */
export enum VexFormat {
  OpenVex = "openvex",
  CycloneDx = "cyclonedx",
}

/** How each format reads in export menus. */
export const VEX_FORMATS: {
  id: VexFormat;
  name: string;
  description: string;
}[] = [
  {
    id: VexFormat.OpenVex,
    name: "OpenVEX",
    description: "Exploitability statements, as OpenVEX",
  },
  {
    id: VexFormat.CycloneDx,
    name: "CycloneDX VEX",
    description:
      "The components and their vulnerabilities, as a CycloneDX 1.6 BOM",
  },
];
