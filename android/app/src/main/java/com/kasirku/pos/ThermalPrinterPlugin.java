package com.kasirku.pos;

import android.Manifest;
import android.annotation.SuppressLint;
import android.bluetooth.BluetoothAdapter;
import android.bluetooth.BluetoothDevice;
import android.bluetooth.BluetoothManager;
import android.bluetooth.BluetoothSocket;
import android.content.pm.PackageManager;
import android.os.Build;
import android.util.Base64;

import androidx.core.content.ContextCompat;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

import java.io.IOException;
import java.io.OutputStream;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

@CapacitorPlugin(
    name = "ThermalPrinter",
    permissions = {
        @Permission(
            alias = "bluetoothConnect",
            strings = { Manifest.permission.BLUETOOTH_CONNECT }
        )
    }
)
public class ThermalPrinterPlugin extends Plugin {

    private static final UUID SPP_UUID = UUID.fromString("00001101-0000-1000-8000-00805F9B34FB");
    private final ExecutorService executor = Executors.newSingleThreadExecutor();

    private BluetoothAdapter getBluetoothAdapter() {
        BluetoothManager manager = getContext().getSystemService(BluetoothManager.class);
        if (manager != null) {
            return manager.getAdapter();
        }
        return BluetoothAdapter.getDefaultAdapter();
    }

    private boolean hasBluetoothConnectPermission() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) {
            return true;
        }
        return ContextCompat.checkSelfPermission(
            getContext(),
            Manifest.permission.BLUETOOTH_CONNECT
        ) == PackageManager.PERMISSION_GRANTED;
    }

    @PluginMethod
    public void listPairedPrinters(PluginCall call) {
        if (!hasBluetoothConnectPermission()) {
            requestPermissionForAlias("bluetoothConnect", call, "onListPrintersPermission");
            return;
        }
        resolvePairedPrinters(call);
    }

    @PermissionCallback
    private void onListPrintersPermission(PluginCall call) {
        if (getPermissionState("bluetoothConnect") == PermissionState.GRANTED || hasBluetoothConnectPermission()) {
            resolvePairedPrinters(call);
        } else {
            call.reject("Izin Bluetooth ditolak. Aktifkan izin Perangkat Terdekat untuk mencetak.");
        }
    }

    @SuppressLint("MissingPermission")
    private void resolvePairedPrinters(PluginCall call) {
        BluetoothAdapter adapter = getBluetoothAdapter();
        if (adapter == null) {
            call.reject("Perangkat ini tidak memiliki modul Bluetooth.");
            return;
        }
        if (!adapter.isEnabled()) {
            call.reject("Bluetooth HP belum aktif. Nyalakan Bluetooth terlebih dahulu.");
            return;
        }

        JSArray devicesArray = new JSArray();
        Set<BluetoothDevice> bondedDevices = adapter.getBondedDevices();
        if (bondedDevices != null) {
            for (BluetoothDevice device : bondedDevices) {
                JSObject obj = new JSObject();
                String name = device.getName();
                obj.put("name", (name != null && !name.isEmpty()) ? name : device.getAddress());
                obj.put("address", device.getAddress());
                devicesArray.put(obj);
            }
        }

        JSObject result = new JSObject();
        result.put("devices", devicesArray);
        call.resolve(result);
    }

    @PluginMethod
    public void printEscPos(PluginCall call) {
        if (!hasBluetoothConnectPermission()) {
            requestPermissionForAlias("bluetoothConnect", call, "onPrintPermission");
            return;
        }
        executePrint(call);
    }

    @PermissionCallback
    private void onPrintPermission(PluginCall call) {
        if (getPermissionState("bluetoothConnect") == PermissionState.GRANTED || hasBluetoothConnectPermission()) {
            executePrint(call);
        } else {
            call.reject("Izin Bluetooth ditolak.");
        }
    }

    @SuppressLint("MissingPermission")
    private void executePrint(PluginCall call) {
        String address = call.getString("address");
        String dataBase64 = call.getString("dataBase64");

        if (address == null || address.trim().isEmpty()) {
            call.reject("Alamat MAC printer belum dipilih.");
            return;
        }
        if (dataBase64 == null || dataBase64.isEmpty()) {
            call.reject("Data struk kosong.");
            return;
        }

        BluetoothAdapter adapter = getBluetoothAdapter();
        if (adapter == null || !adapter.isEnabled()) {
            call.reject("Bluetooth tidak aktif.");
            return;
        }

        final byte[] payload;
        try {
            payload = Base64.decode(dataBase64, Base64.DEFAULT);
        } catch (IllegalArgumentException ex) {
            call.reject("Data Base64 struk tidak valid.");
            return;
        }

    executor.execute(() -> {
      BluetoothSocket socket = null;
      try {
        if (
          Build.VERSION.SDK_INT < Build.VERSION_CODES.S ||
          ContextCompat.checkSelfPermission(
            getContext(),
            Manifest.permission.BLUETOOTH_SCAN
          ) == PackageManager.PERMISSION_GRANTED
        ) {
          try {
            adapter.cancelDiscovery();
          } catch (SecurityException ignored) {
            // Aman dilewati: plugin ini tidak menjalankan discovery
          }
        }
        BluetoothDevice device = adapter.getRemoteDevice(address);
                socket = device.createRfcommSocketToServiceRecord(SPP_UUID);
                socket.connect();

                OutputStream out = socket.getOutputStream();
                final int chunkSize = 256;
                for (int offset = 0; offset < payload.length; offset += chunkSize) {
                    int len = Math.min(chunkSize, payload.length - offset);
                    out.write(payload, offset, len);
                    out.flush();
                    if (offset + len < payload.length) {
                        Thread.sleep(25);
                    }
                }
                long drainMs = Math.max(600L, Math.min(3500L, payload.length / 3L));
                Thread.sleep(drainMs);

                JSObject res = new JSObject();
                res.put("printed", true);
                call.resolve(res);
            } catch (Exception ex) {
                call.reject("Gagal mencetak ke printer termal: " + ex.getMessage(), ex);
            } finally {
                if (socket != null) {
                    try {
                        socket.close();
                    } catch (IOException ignored) {
                        // Abaikan error saat menutup socket
                    }
                }
            }
        });
    }

    @Override
    protected void handleOnDestroy() {
        executor.shutdownNow();
        super.handleOnDestroy();
    }
}
