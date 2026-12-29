import { type FilesService, getFiles as files_getFiles, createFile as files_createFile, getFilesSchema as files_getFilesSchema } from "./FilesService.js";
import type { EmptyService } from "./EmptyService.js";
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
