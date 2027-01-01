// Port to auto-close open content reports when their piece is published.

export interface ReportAutoResolver {
  resolvePublished(pieceIds: readonly string[]): Promise<number>;
}

export const NO_REPORT_AUTO_RESOLVER: ReportAutoResolver = {
  resolvePublished: () => Promise.resolve(0),
};
