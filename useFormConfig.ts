import { useMemo } from 'react';
// Yup is a JavaScript schema builder for value parsing and validation.
import * as yup from 'yup';
import { IAttributes } from 'oneentry/dist/base/utils';

/**
 * Helper function used specifically for timeInterval inputs.
 * Removes a prefix before the first underscore to get clean subkeys.
 * Example: "date_title" → "title"
 */
function stripPrefix(key: string): string {
    return key.replace(/^[^.]*?_/, '');
}

/**
 * useFormConfig - Dynamically builds form configuration.
 *
 * @param inputsConfig Array of input definitions (usually from a CMS or schema)
 * @returns {
 *   fields: metadata for each field,
 *   initialValues: data for rendering each field in Formik,
 *   validationSchema: Yup schema for validating the form
 * }
 */
export default function useFormConfig<T extends string = string>(
    inputsConfig: IAttributes[] = [],
): {
    fields: Record<T, { type: string } & Record<string, any>>;
    initialValues: Record<T, any>;
    validationSchema: yup.ObjectSchema<Record<T, any>>;
} {
    return useMemo(() => {
        const initialValues = {} as Record<T, any>;
        const validationShape = {} as Record<T, yup.AnySchema>;
        const fields = {} as Record<T, { type: string; label?: string; placeholder?: string }>;

        for (const input of inputsConfig) {
            const { marker, type, additionalFields = [], validators } = input;

            // Convert additionalFields array into a key-value object
            const meta = additionalFields.reduce((acc: Record<string, string>, { marker, value }: { marker: string; value: string }) => {
                acc[marker] = value;
                return acc;
            }, {});

            switch (input.type) {
                case 'timeInterval':
                    // Special case: split this into two fields (e.g., date and time)
                    const dateKey = `${marker}_date` as T;
                    const timeKey = `${marker}_time` as T;

                    // Extract additional metadata for date/time fields
                    const metaDate = Object.fromEntries(
                        Object.entries(meta)
                            .filter(([key]) => key.toLowerCase().includes('date'))
                            .map(([key, value]) => [stripPrefix(key), value])
                    );

                    const metaTime = Object.fromEntries(
                        Object.entries(meta)
                            .filter(([key]) => key.toLowerCase().includes('time'))
                            .map(([key, value]) => [stripPrefix(key), value])
                    );

                    // Register time field if metadata exists
                    if (Object.keys(metaTime).length !== 0) {
                        initialValues[timeKey] = '';
                        validationShape[timeKey] = buildYupValidator('time', validators);
                        fields[timeKey] = {
                            type: 'time',
                            ...metaTime,
                        };
                    }

                    // Register date field if metadata exists
                    if (Object.keys(metaDate).length !== 0) {
                        initialValues[dateKey] = '';
                        validationShape[dateKey] = buildYupValidator('date', validators);
                        fields[dateKey] = {
                            type: 'date',
                            ...metaDate,
                        };
                    }

                    break;

                // Default case: normal single-field inputs
                default:
                    initialValues[marker as T] = '';
                    validationShape[marker as T] = buildYupValidator(type, validators);
                    fields[marker as T] = {
                        type,
                        ...meta,
                    };
                    break;
            }
        }

        // Build the final Yup schema object
        const validationSchema = yup.object().shape(validationShape) as yup.ObjectSchema<
            Record<T, any>
        >;

        return { fields, initialValues, validationSchema };
    }, [inputsConfig]);
}

/**
 * Spec of validators from CMS.
 * Describes possible validation rules per field.
 */
type ValidatorSpec = {
    /** Required field */
    requiredValidator?: { customErrorText?: string };

    /** Email Verification */
    emailInspectionValidator?: { customErrorText?: string };

    /** Checking the string */
    stringInspectionValidator?: {
        customErrorText?: string;
        stringMin?: string;
        stringMax?: string;
        stringLength?: string;
    };

    /** Comparison */
    comparisonValidator?: {
        customErrorText?: string;
        operator?: string;
        compareAttribute?: string;
    };
};

/**
 * Builds a Yup validation schema based on type and validator rules.
 *
 * @param type - Field base type ('string', 'number', 'boolean', etc.)
 * @param validators - Optional validation configuration from CMS
 * @returns Yup.AnySchema - Validated schema
 */
function buildYupValidator(
    type: string,
    validators: ValidatorSpec = {}
): yup.AnySchema {
    let schema: yup.AnySchema;

    switch (type) {
        case 'number':
            schema = yup.number();
            break;
        case 'boolean':
            schema = yup.boolean();
            break;
        case 'string':
        default:
            schema = yup.string();
            break;
    }

    const {
        requiredValidator,
        emailInspectionValidator,
        stringInspectionValidator,
        comparisonValidator,
    } = validators;

    if (requiredValidator) {
        schema = schema.required(requiredValidator.customErrorText || 'Required');
    }

    if (emailInspectionValidator) {
        schema = (schema as yup.StringSchema).email(
            emailInspectionValidator.customErrorText || 'Invalid email'
        );
    }

    if (comparisonValidator) {
        const { compareAttribute, customErrorText, operator } = comparisonValidator;

        schema = (schema as yup.StringSchema).oneOf([yup.ref(compareAttribute || '')], customErrorText || 'Passwords do not match');
    }

    if (stringInspectionValidator) {
        const {
            stringMin,
            stringMax,
            stringLength,
            customErrorText,
        } = stringInspectionValidator;

        const err = customErrorText ?? 'Invalid length';

        if (stringLength) {
            schema = (schema as yup.StringSchema).length(Number(stringLength), err);
        } else {
            if (stringMin) {
                schema = (schema as yup.StringSchema).min(Number(stringMin), err);
            }
            if (stringMax) {
                schema = (schema as yup.StringSchema).max(Number(stringMax), err);
            }
        }
    }

    return schema;
}
