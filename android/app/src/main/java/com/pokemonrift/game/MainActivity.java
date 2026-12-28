package com.pokemonrift.game;

import android.os.Bundle;
import androidx.activity.OnBackPressedCallback;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(NearbyPlugin.class);
        super.onCreate(savedInstanceState);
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
