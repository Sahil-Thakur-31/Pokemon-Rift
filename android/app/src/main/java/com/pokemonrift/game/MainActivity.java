package com.pokemonrift.game;

import android.os.Bundle;
import android.view.View;
import androidx.activity.OnBackPressedCallback;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(NearbyPlugin.class);
        super.onCreate(savedInstanceState);
        // From Android 15 on, an app draws behind the status and navigation bars. Keep the game clear of them, of a camera
        // cut-out and of the keyboard; the bars show the window's own dark colour.
        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
        WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView()).setAppearanceLightStatusBars(false);
        WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView()).setAppearanceLightNavigationBars(false);
        View root = findViewById(android.R.id.content);
        root.setBackgroundColor(androidx.core.content.ContextCompat.getColor(this, R.color.rift_bar));
        ViewCompat.setOnApplyWindowInsetsListener(root, (v, all) -> {
            Insets i = all.getInsets(
                WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout() | WindowInsetsCompat.Type.ime()
            );
            v.setPadding(i.left, i.top, i.right, i.bottom);
            return WindowInsetsCompat.CONSUMED;
        });
        // The game decides what Back does: close a window, open the battle menu or go Home.
        // On Home the app steps aside, so a running battle is still there afterwards.
        getOnBackPressedDispatcher()
            .addCallback(
                this,
                new OnBackPressedCallback(true) {
                    @Override
                    public void handleOnBackPressed() {
                        bridge
                            .getWebView()
                            .evaluateJavascript(
                                "!!(window.riftBack&&riftBack())",
                                handled -> {
                                    if (!"true".equals(handled)) moveTaskToBack(true);
                                }
                            );
                    }
                }
            );
    }
}
