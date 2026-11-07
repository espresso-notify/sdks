import type { NativeInAppRuntime } from './index';
export declare function setActiveRuntime(runtime: NativeInAppRuntime | null): void;
export declare function getActiveRuntime(): NativeInAppRuntime | null;
export declare function subscribeActiveRuntime(listener: () => void): () => void;
