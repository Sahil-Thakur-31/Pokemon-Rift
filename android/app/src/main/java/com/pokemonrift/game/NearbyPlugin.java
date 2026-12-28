package com.pokemonrift.game;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.net.wifi.WifiManager;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.IOException;
import java.io.OutputStream;
import java.net.DatagramPacket;
import java.net.DatagramSocket;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.InterfaceAddress;
import java.net.NetworkInterface;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Lets copies of the game on the same Wi-Fi (or on one phone's hotspot) talk to each other, with no server.
 * Everything is a small UDP packet on one port: sent to the whole network to be found, or to one phone.
 * The game itself (public/js/online.js) decides what the packets say.
 */
@CapacitorPlugin(name = "Nearby")
public class NearbyPlugin extends Plugin {

    static final int PORT = 47777;
    private DatagramSocket socket;
    private WifiManager.MulticastLock lock;
    private final ExecutorService out = Executors.newSingleThreadExecutor();
    // While the app is in the background the game is paused, so packets for it are dropped.
    private volatile boolean paused = false;

    @PluginMethod
    public synchronized void start(PluginCall call) {
        try {
            if (socket == null || socket.isClosed()) {
                DatagramSocket s = new DatagramSocket(null);
                s.setReuseAddress(true);
                s.setBroadcast(true);
                s.bind(new InetSocketAddress(PORT));
                socket = s;
                Thread reader = new Thread(() -> read(s), "rift-nearby");
                reader.setDaemon(true);
                reader.start();
            }
            // Many phones ignore packets sent to the whole network unless an app asks for them.
            WifiManager wifi = (WifiManager) getContext().getApplicationContext().getSystemService(Context.WIFI_SERVICE);
            if (wifi != null && lock == null) {
                lock = wifi.createMulticastLock("rift-nearby");
                lock.setReferenceCounted(false);
            }
            if (lock != null && !lock.isHeld()) lock.acquire();
            call.resolve();
        } catch (Exception e) {
            call.reject("Nearby play could not start: " + e.getMessage());
        }
    }

    private void read(DatagramSocket s) {
        byte[] buf = new byte[65535];
        while (!s.isClosed()) {
            try {
                DatagramPacket p = new DatagramPacket(buf, buf.length);
                s.receive(p);
                if (paused) continue;
                JSObject d = new JSObject();
                d.put("host", p.getAddress().getHostAddress());
                d.put("text", new String(p.getData(), p.getOffset(), p.getLength(), StandardCharsets.UTF_8));
                notifyListeners("packet", d);
            } catch (Exception e) {
                if (s.isClosed()) return;
            }
        }
    }

    /** host "*" sends to every network this phone is on; anything else is one phone's address. */
    @PluginMethod
    public void send(PluginCall call) {
        String host = call.getString("host", "");
        String text = call.getString("text", "");
        DatagramSocket s = socket;
        if (s == null || s.isClosed()) {
            call.reject("Not started");
            return;
        }
        out.execute(() -> {
            byte[] data = text.getBytes(StandardCharsets.UTF_8);
            try {
                List<InetAddress> to = "*".equals(host) ? broadcasts() : Collections.singletonList(InetAddress.getByName(host));
                if (to.isEmpty()) throw new IOException("No Wi-Fi");
                IOException last = null;
                int sent = 0;
                for (InetAddress a : to) {
                    try {
                        s.send(new DatagramPacket(data, data.length, a, PORT));
                        sent++;
                    } catch (IOException e) {
                        last = e;
                    }
                }
                if (sent == 0) throw last;
                call.resolve();
            } catch (Exception e) {
                call.reject("Not connected: " + e.getMessage());
            }
        });
    }

    /** Saves a text file (the game's backup) where the player chooses. Resolves with saved: false when they step back. */
    @PluginMethod
    public void saveFile(PluginCall call) {
        if (call.getString("text") == null) {
            call.reject("Nothing to save");
            return;
        }
        Intent i = new Intent(Intent.ACTION_CREATE_DOCUMENT);
        i.addCategory(Intent.CATEGORY_OPENABLE);
        i.setType("application/json");
        i.putExtra(Intent.EXTRA_TITLE, call.getString("name", "pokemon-rift-backup.json"));
        try {
            startActivityForResult(call, i, "fileChosen");
        } catch (Exception e) {
            call.reject("This phone has no app for saving files");
        }
    }

    @ActivityCallback
    private void fileChosen(PluginCall call, ActivityResult result) {
        if (call == null) return;
        Uri to = result.getData() == null ? null : result.getData().getData();
        JSObject r = new JSObject();
        if (result.getResultCode() != Activity.RESULT_OK || to == null) {
            r.put("saved", false);
            call.resolve(r);
            return;
        }
        try (OutputStream o = getContext().getContentResolver().openOutputStream(to, "wt")) {
            if (o == null) throw new IOException("No access");
            o.write(call.getString("text", "").getBytes(StandardCharsets.UTF_8));
            r.put("saved", true);
            call.resolve(r);
        } catch (Exception e) {
            call.reject("The file could not be written: " + e.getMessage());
        }
    }

    /** The broadcast address of each Wi-Fi or hotspot network. Mobile data has none, so it is left out. */
    private List<InetAddress> broadcasts() throws IOException {
        Set<InetAddress> list = new LinkedHashSet<>();
        for (NetworkInterface n : Collections.list(NetworkInterface.getNetworkInterfaces())) {
            if (!n.isUp() || n.isLoopback()) continue;
            for (InterfaceAddress a : n.getInterfaceAddresses()) {
                if (a.getBroadcast() != null) list.add(a.getBroadcast());
            }
        }
        return new ArrayList<>(list);
    }

    @Override
    protected void handleOnPause() {
        paused = true;
        // Listening to the whole network keeps the Wi-Fi chip awake, so it stops while the game is in the background.
        if (lock != null && lock.isHeld()) lock.release();
    }

    @Override
    protected void handleOnResume() {
        paused = false;
        if (lock != null && !lock.isHeld()) lock.acquire();
    }

    @Override
    protected void handleOnDestroy() {
        if (socket != null) socket.close();
        if (lock != null && lock.isHeld()) lock.release();
        out.shutdownNow();
    }
}
