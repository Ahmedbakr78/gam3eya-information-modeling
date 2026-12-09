# Security policy

## Scope

This repository is a static, single-user teaching project:

- a SQLite database with sample data,
- a static website and a local-first web app (no server, no network calls at runtime),
- build scripts in Python.

There is no authentication, no user data collection and no hosted service. The most relevant classes of issue are therefore things like script injection in the generated site, unsafe handling of imported JSON in the app, or a dependency problem in the build tooling.

## Supported versions

Security fixes land on the latest release (currently **v1.1.0**).

## Reporting a vulnerability

Please **do not open a public issue** for a security problem.

1. Use GitHub's private vulnerability reporting on this repository: **Security → Report a vulnerability**.
2. Or contact the maintainer through [github.com/Ahmedbakr78](https://github.com/Ahmedbakr78).

Include what you can: affected file or page, steps to reproduce, and the impact you expect.

## What to expect

- Acknowledgement as soon as reasonably possible.
- An assessment and a fix or an explanation, whichever is honest.
- Credit in the release notes if you want it.

## Good practice for users of the demo

The app stores its edits in your browser's `localStorage`. Importing a JSON file from an untrusted source is an untrusted-input operation -- review it like any file you did not generate.
