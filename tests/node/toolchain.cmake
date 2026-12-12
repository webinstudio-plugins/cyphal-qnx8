# Script-mode contract test. No compiler, SDK, emulation or target is used.
set(ENV{QNX_HOST} "/test/sdp/host")
set(ENV{QNX_TARGET} "/test/sdp/target")
set(EXTRA_CMAKE_C_FLAGS "-D_QNX_SOURCE")
set(EXTRA_CMAKE_LINKER_FLAGS "-Wl,--build-id=md5")
include("${PORT}/qnx.nto.toolchain.cmake")
if(NOT CMAKE_SYSTEM_NAME STREQUAL "QNX" OR NOT QNX OR
   NOT CMAKE_C_COMPILER MATCHES "/usr/bin/qcc(.exe)?$" OR
   NOT CMAKE_CXX_COMPILER MATCHES "/usr/bin/q[+][+](.exe)?$" OR
   NOT CMAKE_AR MATCHES "/nto${EXPECT_CPU}-ar(.exe)?$" OR
   NOT CMAKE_RANLIB MATCHES "/nto${EXPECT_CPU}-ranlib(.exe)?$" OR
   NOT CMAKE_C_FLAGS_INIT STREQUAL "-Vgcc_nto${CMAKE_SYSTEM_PROCESSOR} -D_QNX_SOURCE" OR
   NOT CMAKE_EXE_LINKER_FLAGS_INIT STREQUAL "-Wl,--build-id=md5" OR
   NOT CMAKE_FIND_ROOT_PATH_MODE_PROGRAM STREQUAL "NEVER" OR
   NOT CMAKE_FIND_ROOT_PATH_MODE_LIBRARY STREQUAL "ONLY")
    message(FATAL_ERROR "Unexpected QNX compiler/archiver selection")
endif()
