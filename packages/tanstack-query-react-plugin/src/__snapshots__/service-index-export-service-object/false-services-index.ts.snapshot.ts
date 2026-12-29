import { getFiles as files_getFiles, createFile as files_createFile, getFilesSchema as files_getFilesSchema } from "./FilesService.js";
export const services = {
    files: {
        getFiles: files_getFiles,
        createFile: files_createFile,
        getFilesSchema: files_getFilesSchema
    },
    empty: {}
} as const;
