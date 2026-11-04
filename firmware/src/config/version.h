#ifndef version_H_
#define version_H_

// Hyper VCU Police Edition has its own version numbers. They are independent of the upstream
// project (Ultrawipf/hypervcu), which this firmware was forked from at upstream version 0.1.10.
//
// Scheme: MAJOR.MINOR
//   MAJOR  incompatible change, for example a settings layout that needs to be configured again
//   MINOR  every other release: new features and bug fixes
//
// To release: change the numbers below, add a changelog entry in README.md and tag the commit vMAJOR.MINOR.

#define VERSION_MAJOR 1
#define VERSION_MINOR 3

#define VERSION_EDITION "Police Edition"
#define VERSION_UPSTREAM "0.1.10" // Upstream version this edition was forked from

#define VERSION_STR_(x) #x
#define VERSION_STR(x) VERSION_STR_(x)
#define VERSIONSTR VERSION_STR(VERSION_MAJOR) "." VERSION_STR(VERSION_MINOR)

// Git revision and date of the build. Written by scripts/build_info.py before every build.
#if __has_include("config/build_info.h")
#include "config/build_info.h"
#endif
#ifndef BUILD_GIT
#define BUILD_GIT "unknown"
#endif
#ifndef BUILD_DATE
#define BUILD_DATE "unknown"
#endif

#endif
