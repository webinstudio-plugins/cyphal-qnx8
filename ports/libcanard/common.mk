ifndef QCONFIG
QCONFIG=qconfig.mk
endif
include $(QCONFIG)
include $(MKFILES_ROOT)/qmacros.mk

NAME=libcanard
INSTALL_ROOT ?= $(INSTALL_ROOT_$(OS))
PREFIX ?= /usr/local
CMAKE_BUILD_TYPE ?= Release
PORT_ROOT := $(abspath ..)
QNX_PROJECT_ROOT ?= $(PORT_ROOT)/../../third_party/$(NAME)

# qtargets drives all through the port's CMake build.
ALL_DEPENDENCIES = canard_all
.PHONY: canard_all install check clean
CFLAGS += $(FLAGS) -D_QNX_SOURCE
LDFLAGS += -Wl,--build-id=md5
include $(MKFILES_ROOT)/qtargets.mk

# Keep host staging paths out of the target pkg-config file.
CMAKE_FIND_ROOT_PATH := $(QNX_TARGET);$(QNX_TARGET)/$(CPUVARDIR);$(INSTALL_ROOT)/$(CPUVARDIR)
CMAKE_MODULE_PATH := $(QNX_TARGET)/$(CPUVARDIR)$(PREFIX)/lib/cmake;$(INSTALL_ROOT)/$(CPUVARDIR)$(PREFIX)/lib/cmake
CMAKE_ARGS = -DCMAKE_TOOLCHAIN_FILE="$(PORT_ROOT)/qnx.nto.toolchain.cmake" \
             -DCMAKE_SYSTEM_PROCESSOR=$(CPUVARDIR) -DCPU=$(CPU) \
             -DCMAKE_INSTALL_PREFIX="$(PREFIX)" \
             -DCMAKE_STAGING_PREFIX="$(INSTALL_ROOT)/$(CPUVARDIR)$(PREFIX)" \
             -DCMAKE_INSTALL_INCLUDEDIR="$(INSTALL_ROOT)$(PREFIX)/include" \
             -DCMAKE_FIND_ROOT_PATH="$(CMAKE_FIND_ROOT_PATH)" \
             -DCMAKE_MODULE_PATH="$(CMAKE_MODULE_PATH)" \
             -DCMAKE_BUILD_TYPE=$(CMAKE_BUILD_TYPE) \
             -DEXTRA_CMAKE_C_FLAGS="$(CFLAGS)" \
             -DEXTRA_CMAKE_CXX_FLAGS="$(CFLAGS)" \
             -DEXTRA_CMAKE_LINKER_FLAGS="$(LDFLAGS)" \
             -DUPSTREAM_DIR="$(QNX_PROJECT_ROOT)" -DBUILD_TESTING=ON

ifndef NO_TARGET_OVERRIDE
canard_all:
	cmake -S "$(PORT_ROOT)" -B build $(CMAKE_ARGS)
	cmake --build build --parallel $(firstword $(JLEVEL) 4)

install: canard_all
	cmake --install build

# Enumerate cross tests here. Run the staged executable on the target.
check: install
	cd build && ctest -N
	@echo "Target runner: $(INSTALL_ROOT)/$(CPUVARDIR)$(PREFIX)/bin/$(NAME)_tests/base_testsuite.sh"

clean iclean spotless:
	cmake -E remove_directory build
endif
