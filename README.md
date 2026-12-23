<a name="readme-top"></a>
<div align="center">

# DreamLight

Create animation for your lights in seconds

</div>


<div align="center"><h4><a href="#-table-of-contents">️Table of Contents</a> • <a href="#about-the-project">About the Project</a> • <a href="#features">Features</a> • <a href="#stack-tech">Stack Tech</a> • <a href="#-setup">️Setup</a> • <a href="#about-the-author">About the Author</a> • <a href="#license">License</a></h4></div>

## ️Table of Contents
 <details>
<summary>Open Contents</summary>

- [DreamLight](#dreamlight)
  - [About the Project](#about-the-project)
  - [Features](#features)
  - [Stack Tech](#stack-tech)
  - [️Setup](#setup)
    - [Installation](#installation)
  - [About the Author](#about-the-author)
  - [License](#license)
</details>

## About the Project

This project is an open source project, made for my studies at Diiage. It allows you to create custom animations for all lights using the DMX protocol easily, with a SCRATCH-like editor.



## Features

1. **Test your lights**

Control your lights : color, movement

2. **Create animations**

Create animation with a simple editor 



## Stack Tech
- [![Vitest][Vitest-badge]][Vitest-url] - A Vite-native unit test framework

[Vitest-badge]: https://img.shields.io/badge/Vitest-729B1B?style=for-the-badge&logo=vitest
[Vitest-url]: https://vitest.dev
- [![Electron][Electron-badge]][Electron-url] - Build cross-platform desktop apps with web tech

[Electron-badge]: https://img.shields.io/badge/Electron-47848F?style=for-the-badge&logo=electron
[Electron-url]: https://www.electronjs.org
- [![ESLint][ESLint-badge]][ESLint-url] - An open-source JavaScript linter tool

[ESLint-badge]: https://img.shields.io/badge/ESLint-4B32C3?style=for-the-badge&logo=eslint
[ESLint-url]: https://eslint.org
- [![vite][vite-badge]][vite-url] - A fast and opinionated frontend build tool

[vite-badge]: https://img.shields.io/badge/vite-646CFF?style=for-the-badge&logo=vite
[vite-url]: https://vite.dev
- [![Node.js][Node.js-badge]][Node.js-url] - A JavaScript runtime environment

[Node.js-badge]: https://img.shields.io/badge/Node.js-68A063?style=for-the-badge&logo=nodejs
[Node.js-url]: https://nodejs.org
- [![Vue.js][Vue.js-badge]][Vue.js-url] - An open-source JavaScript library for building user interfaces

[Vue.js-badge]: https://img.shields.io/badge/Vue.js-41B883?style=for-the-badge&logo=vue
[Vue.js-url]: https://vuejs.org
- [![TypeScript][TypeScript-badge]][TypeScript-url] - A strict syntactical superset of JavaScript

[TypeScript-badge]: https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript
[TypeScript-url]: https://www.typescriptlang.org


## ️Setup

### Installation

To install this project, follow these steps:

1. Simple: download the package for your OS from the [releases](https://github.com/ClementDumont2/dream-light/releases)

   The packages are not signed with a paid certificate, so Windows and macOS warn you on the first launch.

2. Build it yourself (Node.js 24), on the OS you build for:

```bash
npm ci
npm run build:linux # or build:win, build:mac
```

Then plug in your USB-DMX adapter and choose it in the settings (gear icon, top right).

On Linux, your user needs access to the serial port. Run this, then log out and back in:

```bash
sudo usermod -aG dialout $USER
```

### Development

```bash
cp .env.example .env
npm ci
npm run dev
```

With this `.env`, the database is `database.sqlite` in the project folder. Set `RESET_DATABASE="true"` to start from a new one on each launch.

## About the Author

**Clément Dumont**

This project was created by Clément Dumont. Connect with me on [GitHub](https://github.com/ClementDumont2)  to learn more about my projects and professional background.


## License

This project is licensed under the [MIT License](https://opensource.org/licenses/MIT).


<p align="right"><a href="#readme-top">(Back to top)</a></p>

---