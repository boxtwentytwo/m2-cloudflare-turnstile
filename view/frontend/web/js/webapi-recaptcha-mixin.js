define([
    'Magento_ReCaptchaWebapiUi/js/webapiReCaptchaRegistry'
], function (registry) {
    'use strict';

    /**
     * Web API (header flow) triggers for Turnstile.
     *
     * For a non-invisible widget the core trigger reads grecaptcha.getResponse()
     * synchronously and hands the result to the registry listeners. That assumes
     * a reCAPTCHA v2 checkbox which the customer has already ticked. Turnstile
     * issues its token asynchronously, so a trigger that fires before the widget
     * is solved passes `undefined`: the checkout place-order mixin then sends the
     * request without the X-ReCaptcha header and the server rejects it with
     * "ReCaptcha validation failed". Instead, wait for the widget callback.
     */
    return function (webapiReCaptcha) {
        return webapiReCaptcha.extend({
            /**
             * @inheritdoc
             */
            initParentForm: function (parentForm, widgetId) {
                var self = this,
                    id;

                this._super(parentForm, widgetId);

                if (!this.settings || !this.settings.turnstile || this.autoTrigger) {
                    return;
                }

                id = this.getReCaptchaId();
                registry.triggers[id] = function () {
                    // eslint-disable-next-line no-undef
                    var token = grecaptcha.getResponse(widgetId);

                    if (token) {
                        self.reCaptchaCallback(token);

                        return;
                    }

                    // The caller registered its listener before triggering, and the
                    // place-order mixin removes it as soon as the trigger returns
                    // (it treats the widget as a solved checkbox). Keep it for the
                    // widget callback.
                    self._pendingTurnstileListener = registry._listeners[id];
                };
            },

            /**
             * @inheritdoc
             */
            reCaptchaCallback: function (token) {
                var pending = this._pendingTurnstileListener;

                this._super(token);

                if (!pending || !token) {
                    return;
                }

                this._pendingTurnstileListener = null;

                // Still registered means _super() has already notified it.
                if (registry._listeners[this.getReCaptchaId()] !== pending) {
                    pending(token);
                }
            }
        });
    };
});
