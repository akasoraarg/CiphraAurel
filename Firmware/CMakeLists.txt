cmake_minimum_required(VERSION 3.16)

# ESP-IDF + LVGL project for Waveshare ESP32-S3-Touch-LCD-7
# Target: 800x480 IPS display, ESP32-S3 dual-core LX7, 16MB Flash, 8MB PSRAM

set(EXTRA_COMPONENT_DIRS
    $ENV{IDF_PATH}/components
    ${CMAKE_CURRENT_SOURCE_DIR}/components
)

include($ENV{IDF_PATH}/tools/cmake/project.cmake)

project(aurel_commander)
