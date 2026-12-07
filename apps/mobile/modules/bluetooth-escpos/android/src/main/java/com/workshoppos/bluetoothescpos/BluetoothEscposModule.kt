package com.workshoppos.bluetoothescpos

import android.Manifest
import android.annotation.SuppressLint
import android.bluetooth.BluetoothAdapter
import android.bluetooth.BluetoothDevice
import android.bluetooth.BluetoothManager
import android.bluetooth.BluetoothSocket
import android.content.Context
import android.content.pm.PackageManager
import android.os.Build
import android.util.Base64
import androidx.core.content.ContextCompat
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.IOException
import java.util.UUID
import java.util.concurrent.Executors

/**
 * Minimal Bluetooth Classic SPP transport. The JS layer owns the permission
 * gate, receipt encoding, timeouts, and user-facing state; this module only
 * lists bonded devices and writes ESC/POS bytes to a connected RFCOMM socket.
 *
 * Every promise path resolves or rejects: the permission check runs before any
 * adapter call that needs BLUETOOTH_CONNECT (including `isEnabled` on API 31+),
 * and the whole body is guarded so a revocation race cannot leave a promise
 * pending.
 */
class BluetoothEscposModule : Module() {
  private val executor = Executors.newSingleThreadExecutor()
  private val sppUuid: UUID = UUID.fromString("00001101-0000-1000-8000-00805F9B34FB")

  private val context: Context?
    get() = appContext.reactContext

  @SuppressLint("MissingPermission")
  override fun definition() = ModuleDefinition {
    Name("BluetoothEscpos")

    AsyncFunction("listPairedDevices") { promise: Promise ->
      executor.execute {
        try {
          val ctx = context
          if (ctx == null) {
            promise.reject("BLUETOOTH_UNAVAILABLE", "React context is unavailable", null)
            return@execute
          }
          if (!hasConnectPermission(ctx)) {
            promise.reject("PERMISSION_DENIED", "Bluetooth permission is not granted", null)
            return@execute
          }
          val adapter = adapter(ctx)
          if (adapter == null) {
            promise.reject("BLUETOOTH_UNAVAILABLE", "Bluetooth is not supported", null)
            return@execute
          }
          if (!adapter.isEnabled) {
            promise.reject("BLUETOOTH_UNAVAILABLE", "Bluetooth is disabled", null)
            return@execute
          }
          val devices = adapter.bondedDevices.map { device ->
            mapOf(
              "name" to (device.name ?: device.address),
              "address" to device.address,
            )
          }
          promise.resolve(devices)
        } catch (error: SecurityException) {
          promise.reject("PERMISSION_DENIED", "Bluetooth permission is not granted", error)
        } catch (error: Exception) {
          promise.reject("BLUETOOTH_UNAVAILABLE", "Unable to read paired devices", error)
        }
      }
    }

    AsyncFunction("print") { macAddress: String, payloadBase64: String, promise: Promise ->
      executor.execute {
        var socket: BluetoothSocket? = null
        var phase = "connect"
        try {
          val ctx = context
          if (ctx == null) {
            promise.reject("CONNECT_FAILED", "React context is unavailable", null)
            return@execute
          }
          if (!hasConnectPermission(ctx)) {
            promise.reject("PERMISSION_DENIED", "Bluetooth permission is not granted", null)
            return@execute
          }
          val adapter = adapter(ctx)
          if (adapter == null) {
            promise.reject("BLUETOOTH_UNAVAILABLE", "Bluetooth is not supported", null)
            return@execute
          }
          if (!adapter.isEnabled) {
            promise.reject("BLUETOOTH_UNAVAILABLE", "Bluetooth is unavailable", null)
            return@execute
          }

          val device = adapter.getRemoteDevice(macAddress)
          if (device.bondState != BluetoothDevice.BOND_BONDED) {
            promise.reject("PRINTER_NOT_FOUND", "Printer is not paired", null)
            return@execute
          }
          adapter.cancelDiscovery()
          socket = device.createRfcommSocketToServiceRecord(sppUuid)
          socket.connect()
          phase = "write"
          val bytes = Base64.decode(payloadBase64, Base64.DEFAULT)
          socket.outputStream.use { stream ->
            stream.write(bytes)
            stream.flush()
          }
          promise.resolve(true)
        } catch (error: SecurityException) {
          promise.reject("PERMISSION_DENIED", "Bluetooth permission is not granted", error)
        } catch (error: IllegalArgumentException) {
          promise.reject("PRINTER_NOT_FOUND", "Invalid printer address", error)
        } catch (error: IOException) {
          if (phase == "connect") {
            promise.reject("CONNECT_FAILED", "Unable to connect to the printer", error)
          } else {
            promise.reject("PRINT_FAILED", "Unable to write to the printer", error)
          }
        } catch (error: Exception) {
          promise.reject("PRINT_FAILED", "Printing failed", error)
        } finally {
          runCatching { socket?.close() }
        }
      }
    }
  }

  private fun adapter(context: Context): BluetoothAdapter? =
    context.getSystemService(BluetoothManager::class.java)?.adapter

  private fun hasConnectPermission(context: Context): Boolean {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) {
      return ContextCompat.checkSelfPermission(
        context,
        Manifest.permission.BLUETOOTH,
      ) == PackageManager.PERMISSION_GRANTED
    }
    return ContextCompat.checkSelfPermission(
      context,
      Manifest.permission.BLUETOOTH_CONNECT,
    ) == PackageManager.PERMISSION_GRANTED
  }
}
