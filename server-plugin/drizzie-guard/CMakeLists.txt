cmake_minimum_required(VERSION 3.19)
project(DrizzieGuard LANGUAGES C CXX VERSION 1.0.0)

# O servidor open.mp oficial e 32 bits: o componente tambem precisa ser.
option(GUARD_BUILD_TESTS "Compila o componente de testes (nao usar em producao)" OFF)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
if(NOT CMAKE_BUILD_TYPE AND NOT CMAKE_CONFIGURATION_TYPES)
	set(CMAKE_BUILD_TYPE Release)
endif()

if(UNIX)
	add_compile_options(-m32 -fvisibility=hidden)
	add_link_options(-m32 -static-libgcc -static-libstdc++)
else()
	set(CMAKE_MSVC_RUNTIME_LIBRARY "MultiThreaded$<$<CONFIG:Debug>:Debug>")
	if(NOT CMAKE_SIZEOF_VOID_P EQUAL 4)
		message(FATAL_ERROR "Use -A Win32: o servidor open.mp e 32 bits.")
	endif()
endif()

# Mesmos commits usados pelo open.mp v1.6.7.3218. O SDK e compativel entre versoes,
# mas a rede (NetworkBitStream) nao; por isso ela e conferida tambem em tempo de execucao.
include(FetchContent)
FetchContent_Declare(omp_sdk
	GIT_REPOSITORY https://github.com/openmultiplayer/open.mp-sdk
	GIT_TAG 08cc69a32d96c0eb8fe063d26c78259e54ca853f)
FetchContent_Declare(omp_network
	GIT_REPOSITORY https://github.com/openmultiplayer/open.mp-network
	GIT_TAG dc3eac9d5dc30f96edcf4e7e64f33d8c241d49ff)
FetchContent_Declare(omp_pawn
	GIT_REPOSITORY https://github.com/openmultiplayer/compiler
	GIT_TAG 5904ab8eac2a24706f303422cf1c307b319f76f0
	SOURCE_SUBDIR nao-compilar) # so usamos o cabecalho amx.h
FetchContent_MakeAvailable(omp_sdk omp_network omp_pawn)

add_library(DrizzieGuard SHARED src/component.cpp src/natives.cpp src/text.cpp)
set_target_properties(DrizzieGuard PROPERTIES PREFIX "")
target_link_libraries(DrizzieGuard PRIVATE OMP-SDK OMP-Network)
target_include_directories(DrizzieGuard PRIVATE ${omp_pawn_SOURCE_DIR}/source)
target_compile_definitions(DrizzieGuard PRIVATE PAWN_CELL_SIZE=32 HAVE_STDINT_H HAVE_INTTYPES_H)
if(UNIX)
	target_compile_definitions(DrizzieGuard PRIVATE LINUX)
	target_include_directories(DrizzieGuard PRIVATE ${omp_pawn_SOURCE_DIR}/source/linux)
	target_compile_options(DrizzieGuard PRIVATE -Wall -Wextra -Wno-unused-parameter)
endif()

if(GUARD_BUILD_TESTS)
	add_library(GuardHarness SHARED tests/harness.cpp)
	set_target_properties(GuardHarness PROPERTIES PREFIX "")
	target_link_libraries(GuardHarness PRIVATE OMP-SDK OMP-Network)
endif()
