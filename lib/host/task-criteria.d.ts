export type Artifact = {
    role: string;
    path: string;
    sha256: string;
    bytes: number;
};
export type CheckedProof = {
    value: Record<string, unknown>;
    files: Map<string, Buffer>;
    freshness?: {
        status: 'passed' | 'conflict' | 'unavailable';
        compared: {
            original: string;
            latest: string | null;
        }[];
    };
};
/** @param {unknown} value - disk reference. @returns {value is Artifact} bounded, relative evidence file reference. */
export declare function validArtifact(value: unknown): value is Artifact;
/** @param {import('./task-store.ts').Manifest} manifest - current owner. @returns {{id:string,validatorId:string,version:number,label:string} | undefined} code-owned criterion. */
export declare function trustedCriterion(manifest: import('./task-store.ts').Manifest): {
    id: string;
    validatorId: string;
    version: number;
    label: string;
} | undefined;
/** @param {import('./task-store.ts').TaskData} task - opened task. @param {Record<string,unknown>} row - journal judgment. @returns {string} verified current verdict or unverified. */
export declare function evidenceVerdict(task: import('./task-store.ts').TaskData, row: Record<string, unknown>): string;
