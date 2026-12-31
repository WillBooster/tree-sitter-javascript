#ifndef TREE_SITTER_JAVASCRIPT_FUNCTION_CONTEXT_H_
#define TREE_SITTER_JAVASCRIPT_FUNCTION_CONTEXT_H_

#include "tree_sitter/parser.h"

#include <string.h>

enum { CONTEXT_BYTES = TREE_SITTER_SERIALIZATION_BUFFER_SIZE - 4 };

typedef struct {
    uint16_t depth, generator_bytes;
    // Async bits grow from the front. Generator bits grow from the back only through the deepest generator.
    uint8_t bits[CONTEXT_BYTES];
} FunctionContext;

static bool function_context_async(const FunctionContext *context) {
    unsigned index = context->depth - 1;
    return context->depth && (context->bits[index / 8] & (1u << (index % 8)));
}

static bool function_context_generator(const FunctionContext *context) {
    unsigned index = context->depth - 1;
    return index / 8 < context->generator_bytes && (context->bits[CONTEXT_BYTES - 1 - index / 8] & (1u << (index % 8)));
}

static bool function_context_enter(FunctionContext *context, bool async, bool generator) {
    unsigned index = context->depth;
    unsigned bytes = index / 8 + 1;
    if (bytes + (generator ? bytes : context->generator_bytes) > CONTEXT_BYTES) return false;
    context->depth++;
    if (index % 8 == 0) context->bits[index / 8] = 0;
    if (async) context->bits[index / 8] |= 1u << (index % 8);
    if (generator) {
        uint8_t *start = context->bits + CONTEXT_BYTES - bytes;
        memset(start, 0, bytes - context->generator_bytes);
        *start |= 1u << (index % 8);
        context->generator_bytes = bytes;
    }
    return true;
}

static bool function_context_allow_await(FunctionContext *context) {
    if (!context->depth) return function_context_enter(context, true, false);
    unsigned index = context->depth - 1;
    context->bits[index / 8] |= 1u << (index % 8);
    return true;
}

static void function_context_leave(FunctionContext *context) {
    if (!context->depth) return;
    unsigned index = --context->depth;
    context->bits[index / 8] &= ~(1u << (index % 8));
    if (index / 8 < context->generator_bytes) {
        context->bits[CONTEXT_BYTES - 1 - index / 8] &= ~(1u << (index % 8));
        while (context->generator_bytes && !context->bits[CONTEXT_BYTES - context->generator_bytes]) context->generator_bytes--;
    }
}

static unsigned function_context_serialize(const FunctionContext *context, char *buffer) {
    if (!context->depth) return 0;
    unsigned bytes = (context->depth + 7) / 8;
    memcpy(buffer, &context->depth, 2);
    memcpy(buffer + 2, context->bits, bytes);
    if (context->generator_bytes) {
        memcpy(buffer + 2 + bytes, context->bits + CONTEXT_BYTES - context->generator_bytes, context->generator_bytes);
    }
    return 2 + bytes + context->generator_bytes;
}

static void function_context_deserialize(FunctionContext *context, const char *buffer, unsigned length) {
    if (!length) {
        context->depth = context->generator_bytes = 0;
        return;
    }
    memcpy(&context->depth, buffer, 2);
    unsigned bytes = (context->depth + 7) / 8;
    memcpy(context->bits, buffer + 2, bytes);
    context->generator_bytes = length - 2 - bytes;
    if (context->generator_bytes) {
        memcpy(context->bits + CONTEXT_BYTES - context->generator_bytes, buffer + 2 + bytes, context->generator_bytes);
    }
}

#endif
