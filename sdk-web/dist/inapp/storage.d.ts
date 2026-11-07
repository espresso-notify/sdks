import { StorageAdapter } from "../core/storage";
type IDBFactoryLike = {
    open(name: string, version: number): any;
};
export declare function createIndexedDbStorage(factory?: IDBFactoryLike | null): StorageAdapter;
export {};
