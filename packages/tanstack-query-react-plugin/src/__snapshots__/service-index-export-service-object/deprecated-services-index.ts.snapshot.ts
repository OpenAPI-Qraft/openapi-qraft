import { type FilesService, getFiles as files_getFiles, createFile as files_createFile, getFilesSchema as files_getFilesSchema } from "./FilesService.js";
import type { EmptyService } from "./EmptyService.js";
/** @deprecated Use `typeof services` or import individual service interfaces directly instead. Pass `--service-object-exports false` to omit this export, or `--service-object-exports true` to keep it without deprecation warnings. */
export type Services = {
    files: FilesService;
    empty: EmptyService;
};
export const services = {
    files: {
        getFiles: files_getFiles,
        createFile: files_createFile,
        getFilesSchema: files_getFilesSchema
    },
    empty: {}
} as const;
