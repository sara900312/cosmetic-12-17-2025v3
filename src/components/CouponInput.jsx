import React, { useState, useEffect, useRef } from 'react';
import { useSupabase } from '@/contexts/SupabaseContext';
import { useAuth } from '@/contexts/AuthContext';
import { Gift, X, Check } from 'lucide-react';
import './CouponInput.css';

const CouponInput = ({ productId, onCouponApplied, onCouponRemoved, currentPrice }) => {
  const { supabase } = useSupabase();
  const { user } = useAuth();
  const [couponCode, setCouponCode] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [timeLeft, setTimeLeft] = useState(300); // 5 minutes in seconds
  const [discount, setDiscount] = useState(null);
  const timerRef = useRef(null);

  // Format time for display (mm:ss)
  const formatTime = (seconds) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  // Countdown timer effect
  useEffect(() => {
    if (!appliedCoupon) return;

    timerRef.current = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          handleRemoveCoupon();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [appliedCoupon]);

  // Validate coupon code format (7 alphanumeric)
  const isValidCodeFormat = (code) => {
    return /^[A-Z0-9]{7}$/.test(code.toUpperCase());
  };

  // Handle coupon application
  const handleApplyCoupon = async () => {
    setError('');
    setSuccess('');

    if (!couponCode.trim()) {
      setError('يرجى إدخال رمز الكوبون');
      return;
    }

    if (!isValidCodeFormat(couponCode)) {
      setError('رمز الكوبون يجب أن يكون 7 أحرف/أرقام');
      return;
    }

    setLoading(true);

    try {
      // Call the validate_coupon function
      const { data, error: validationError } = await supabase.rpc('validate_coupon', {
        p_code: couponCode.toUpperCase(),
        p_product_id: productId,
      });

      if (validationError) {
        throw new Error(validationError.message);
      }

      const result = data[0];

      if (!result.is_valid) {
        setError(result.message);
        return;
      }

      // Calculate discount
      let discountAmount = 0;
      if (result.discount_type === 'percentage') {
        discountAmount = (currentPrice * result.discount_value) / 100;
      } else {
        discountAmount = result.discount_value;
      }

      const finalPrice = Math.max(0, currentPrice - discountAmount);

      setAppliedCoupon({
        code: couponCode.toUpperCase(),
        couponId: result.coupon_id,
        discountType: result.discount_type,
        discountValue: result.discount_value,
      });

      setDiscount({
        amount: discountAmount,
        finalPrice: finalPrice,
        isPercentage: result.discount_type === 'percentage',
      });

      setTimeLeft(300);
      setSuccess(`✓ تم تطبيق الكوبون بنجاح! وفرت ${discountAmount.toLocaleString('ar-EG')} د.ع`);
      setCouponCode('');

      // Callback to parent
      if (onCouponApplied) {
        onCouponApplied({
          couponId: result.coupon_id,
          discountAmount,
          finalPrice,
        });
      }

      // Record usage if user is authenticated
      if (user?.id) {
        try {
          const { error: usageError } = await supabase
            .from('coupon_usage')
            .insert([
              {
                coupon_id: result.coupon_id,
                product_id: productId,
                user_id: user.id,
                order_id: null, // Will be set during checkout
                used_at: new Date().toISOString(),
              }
            ]);

          if (usageError) {
            console.warn('Could not record coupon usage:', usageError.message);
          }
        } catch (usageError) {
          console.warn('Could not record coupon usage:', usageError);
        }
      }
    } catch (err) {
      setError(err.message || 'حدث خطأ أثناء التحقق من الكوبون');
    } finally {
      setLoading(false);
    }
  };

  // Remove applied coupon
  const handleRemoveCoupon = () => {
    setAppliedCoupon(null);
    setDiscount(null);
    setTimeLeft(300);
    setSuccess('');
    setError('');

    if (onCouponRemoved) {
      onCouponRemoved();
    }
  };

  // Handle Enter key press
  const handleKeyPress = (e) => {
    if (e.key === 'Enter' && !loading && !appliedCoupon) {
      handleApplyCoupon();
    }
  };

  return (
    <div className="coupon-input-wrapper">
      {!appliedCoupon ? (
        <div className="coupon-input-container">
          <div className="coupon-input-label">
            <Gift className="coupon-icon" />
            <label>أدخل رمز الكوبون</label>
          </div>

          <div className="coupon-input-group">
            <input
              type="text"
              value={couponCode}
              onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
              onKeyPress={handleKeyPress}
              placeholder="XXXXX7X"
              maxLength="7"
              className="coupon-input-field"
              disabled={loading}
            />
            <button
              onClick={handleApplyCoupon}
              disabled={loading || !couponCode.trim()}
              className="coupon-apply-button"
            >
              {loading ? (
                <>
                  <span className="loading-spinner"></span>
                  جاري...
                </>
              ) : (
                <>
                  <Gift className="button-icon" />
                  تطبيق
                </>
              )}
            </button>
          </div>

          {error && (
            <div className="coupon-message error-message">
              <X className="message-icon" />
              {error}
            </div>
          )}

          {success && (
            <div className="coupon-message success-message">
              <Check className="message-icon" />
              {success}
            </div>
          )}
        </div>
      ) : (
        <div className="coupon-applied-container">
          <div className="coupon-applied-header">
            <div className="coupon-applied-info">
              <Check className="coupon-applied-icon" />
              <div>
                <div className="coupon-applied-code">{appliedCoupon.code}</div>
                <div className="coupon-applied-label">تم تطبيق الكوبون</div>
              </div>
            </div>
            <button
              onClick={handleRemoveCoupon}
              className="coupon-remove-button"
              title="إزالة الكوبون"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {discount && (
            <div className="coupon-discount-display">
              <div className="discount-row">
                <span className="discount-label">الخصم:</span>
                <span className="discount-value">
                  -{discount.amount.toLocaleString('ar-EG')} د.ع
                </span>
              </div>
              <div className="discount-row final-price">
                <span className="discount-label">السعر النهائي:</span>
                <span className="discount-value">
                  {discount.finalPrice.toLocaleString('ar-EG')} د.ع
                </span>
              </div>
            </div>
          )}

          <div className="coupon-timer-container">
            <div className="timer-progress-bar">
              <div
                className="timer-progress-fill"
                style={{ width: `${(timeLeft / 300) * 100}%` }}
              ></div>
            </div>
            <div className="timer-text">
              ينتهي في: <span className="timer-value">{formatTime(timeLeft)}</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default CouponInput;
