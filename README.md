# OpenAPI Qraft

This repository houses the OpenAPI Qraft tools, designed to enhance the development experience by providing
generated typesafe TanStack Query wrappers and TypeScript schemas for OpenAPI and AsyncAPI specifications.

## 📦 Packages

### [`@openapi-qraft/cli` 🔗](./packages/openapi-cli/README.md)

A powerful command-line utility for generating service declarations and typed **TanStack Query** interfaces directly from an
**OpenAPI Schema**.

[Read More](./packages/openapi-cli/README.md)

### [`@openapi-qraft/react` 🔗](./packages/react-client/README.md)

A modular **TypeScript** client that facilitates type-safe API requests in React applications, leveraging **TanStack Query**. It
uses a Proxy-based architecture to dynamically call **React Hooks with typed parameters**.

**Main Features:**

- Type-safe API Requests
- Dynamic Proxy-Based Hooks for TanStack React Query
- Safe and compatible integration with TanStack Query

[Read More](./packages/react-client/README.md)

### [`@qraft/cli` 🔗](./packages/cli/README.md)

A unified command-line tool for generating type-safe code from both **OpenAPI** and **AsyncAPI 3.x** specifications,
including `redocly.yaml` configuration support.

[Read More](./packages/cli/README.md)

### [`@qraft/asyncapi-typescript-plugin` 🔗](./packages/asyncapi-typescript-plugin/README.md)

A `@qraft/cli` plugin for generating **TypeScript** schema types from **AsyncAPI 3.x** documents, with built-in
external `$ref` bundling, Multi-Format Schema support, and RFC 7396 trait merging.

[Read More](./packages/asyncapi-typescript-plugin/README.md)

## 🤝 Contributing

Contributions to the OpenAPI Qraft are highly appreciated. Whether it's improving documentation, adding new
features, or reporting issues, your help makes a big difference in making these tools better for everyone.

## 📄 License

All packages within this repository are licensed under the [MIT License](./LICENSE.txt).
