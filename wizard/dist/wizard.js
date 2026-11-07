#!/usr/bin/env node
"use strict";
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __commonJS = (cb, mod) => function __require() {
  return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));

// node_modules/@babel/parser/lib/index.js
var require_lib = __commonJS({
  "node_modules/@babel/parser/lib/index.js"(exports2) {
    "use strict";
    Object.defineProperty(exports2, "__esModule", {
      value: true
    });
    function _objectWithoutPropertiesLoose(r, e) {
      if (null == r) return {};
      var t = {};
      for (var n in r) if ({}.hasOwnProperty.call(r, n)) {
        if (-1 !== e.indexOf(n)) continue;
        t[n] = r[n];
      }
      return t;
    }
    var Position = class {
      constructor(line2, col, index) {
        this.line = void 0;
        this.column = void 0;
        this.index = void 0;
        this.line = line2;
        this.column = col;
        this.index = index;
      }
    };
    var SourceLocation = class {
      constructor(start2, end) {
        this.start = void 0;
        this.end = void 0;
        this.filename = void 0;
        this.identifierName = void 0;
        this.start = start2;
        this.end = end;
      }
    };
    function createPositionWithColumnOffset(position, columnOffset) {
      const {
        line: line2,
        column,
        index
      } = position;
      return new Position(line2, column + columnOffset, index + columnOffset);
    }
    var code = "BABEL_PARSER_SOURCETYPE_MODULE_REQUIRED";
    var ModuleErrors = {
      ImportMetaOutsideModule: {
        message: `import.meta may appear only with 'sourceType: "module"'`,
        code
      },
      ImportOutsideModule: {
        message: `'import' and 'export' may appear only with 'sourceType: "module"'`,
        code
      }
    };
    var NodeDescriptions = {
      ArrayPattern: "array destructuring pattern",
      AssignmentExpression: "assignment expression",
      AssignmentPattern: "assignment expression",
      ArrowFunctionExpression: "arrow function expression",
      ConditionalExpression: "conditional expression",
      CatchClause: "catch clause",
      ForOfStatement: "for-of statement",
      ForInStatement: "for-in statement",
      ForStatement: "for-loop",
      FormalParameters: "function parameter list",
      Identifier: "identifier",
      ImportSpecifier: "import specifier",
      ImportDefaultSpecifier: "import default specifier",
      ImportNamespaceSpecifier: "import namespace specifier",
      ObjectPattern: "object destructuring pattern",
      ParenthesizedExpression: "parenthesized expression",
      RestElement: "rest element",
      UpdateExpression: {
        true: "prefix operation",
        false: "postfix operation"
      },
      VariableDeclarator: "variable declaration",
      YieldExpression: "yield expression"
    };
    var toNodeDescription = (node) => node.type === "UpdateExpression" ? NodeDescriptions.UpdateExpression[`${node.prefix}`] : NodeDescriptions[node.type];
    var StandardErrors = {
      AccessorIsGenerator: ({
        kind
      }) => `A ${kind}ter cannot be a generator.`,
      ArgumentsInClass: "'arguments' is only allowed in functions and class methods.",
      AsyncFunctionInSingleStatementContext: "Async functions can only be declared at the top level or inside a block.",
      AwaitBindingIdentifier: "Can not use 'await' as identifier inside an async function.",
      AwaitBindingIdentifierInStaticBlock: "Can not use 'await' as identifier inside a static block.",
      AwaitExpressionFormalParameter: "'await' is not allowed in async function parameters.",
      AwaitUsingNotInAsyncContext: "'await using' is only allowed within async functions and at the top levels of modules.",
      AwaitNotInAsyncContext: "'await' is only allowed within async functions and at the top levels of modules.",
      BadGetterArity: "A 'get' accessor must not have any formal parameters.",
      BadSetterArity: "A 'set' accessor must have exactly one formal parameter.",
      BadSetterRestParameter: "A 'set' accessor function argument must not be a rest parameter.",
      ConstructorClassField: "Classes may not have a field named 'constructor'.",
      ConstructorClassPrivateField: "Classes may not have a private field named '#constructor'.",
      ConstructorIsAccessor: "Class constructor may not be an accessor.",
      ConstructorIsAsync: "Constructor can't be an async function.",
      ConstructorIsGenerator: "Constructor can't be a generator.",
      DeclarationMissingInitializer: ({
        kind
      }) => `Missing initializer in ${kind} declaration.`,
      DecoratorArgumentsOutsideParentheses: "Decorator arguments must be moved inside parentheses: use '@(decorator(args))' instead of '@(decorator)(args)'.",
      DecoratorBeforeExport: "Decorators must be placed *before* the 'export' keyword. Remove the 'decoratorsBeforeExport: true' option to use the 'export @decorator class {}' syntax.",
      DecoratorsBeforeAfterExport: "Decorators can be placed *either* before or after the 'export' keyword, but not in both locations at the same time.",
      DecoratorConstructor: "Decorators can't be used with a constructor. Did you mean '@dec class { ... }'?",
      DecoratorExportClass: "Decorators must be placed *after* the 'export' keyword. Remove the 'decoratorsBeforeExport: false' option to use the '@decorator export class {}' syntax.",
      DecoratorSemicolon: "Decorators must not be followed by a semicolon.",
      DecoratorStaticBlock: "Decorators can't be used with a static block.",
      DeferImportRequiresNamespace: 'Only `import defer * as x from "./module"` is valid.',
      DeletePrivateField: "Deleting a private field is not allowed.",
      DestructureNamedImport: "ES2015 named imports do not destructure. Use another statement for destructuring after the import.",
      DuplicateConstructor: "Duplicate constructor in the same class.",
      DuplicateDefaultExport: "Only one default export allowed per module.",
      DuplicateExport: ({
        exportName
      }) => `\`${exportName}\` has already been exported. Exported identifiers must be unique.`,
      DuplicateProto: "Redefinition of __proto__ property.",
      DuplicateRegExpFlags: "Duplicate regular expression flag.",
      ElementAfterRest: "Rest element must be last element.",
      EscapedCharNotAnIdentifier: "Invalid Unicode escape.",
      ExportBindingIsString: ({
        localName,
        exportName
      }) => `A string literal cannot be used as an exported binding without \`from\`.
- Did you mean \`export { '${localName}' as '${exportName}' } from 'some-module'\`?`,
      ExportDefaultFromAsIdentifier: "'from' is not allowed as an identifier after 'export default'.",
      ForInOfLoopInitializer: ({
        type
      }) => `'${type === "ForInStatement" ? "for-in" : "for-of"}' loop variable declaration may not have an initializer.`,
      ForInUsing: "For-in loop may not start with 'using' declaration.",
      ForOfAsync: "The left-hand side of a for-of loop may not be 'async'.",
      ForOfLet: "The left-hand side of a for-of loop may not start with 'let'.",
      GeneratorInSingleStatementContext: "Generators can only be declared at the top level or inside a block.",
      IllegalBreakContinue: ({
        type
      }) => `Unsyntactic ${type === "BreakStatement" ? "break" : "continue"}.`,
      IllegalLanguageModeDirective: "Illegal 'use strict' directive in function with non-simple parameter list.",
      IllegalReturn: "'return' outside of function.",
      ImportAttributesUseAssert: "The `assert` keyword in import attributes is deprecated and it has been replaced by the `with` keyword. You can enable the `deprecatedImportAssert` parser plugin to suppress this error.",
      ImportBindingIsString: ({
        importName
      }) => `A string literal cannot be used as an imported binding.
- Did you mean \`import { "${importName}" as foo }\`?`,
      ImportCallArity: `\`import()\` requires exactly one or two arguments.`,
      ImportCallNotNewExpression: "Cannot use new with import(...).",
      ImportCallSpreadArgument: "`...` is not allowed in `import()`.",
      ImportJSONBindingNotDefault: "A JSON module can only be imported with `default`.",
      ImportReflectionHasAssertion: "`import module x` cannot have assertions.",
      ImportReflectionNotBinding: 'Only `import module x from "./module"` is valid.',
      IncompatibleRegExpUVFlags: "The 'u' and 'v' regular expression flags cannot be enabled at the same time.",
      InvalidBigIntLiteral: "Invalid BigIntLiteral.",
      InvalidCodePoint: "Code point out of bounds.",
      InvalidCoverDiscardElement: "'void' must be followed by an expression when not used in a binding position.",
      InvalidCoverInitializedName: "Invalid shorthand property initializer.",
      InvalidDecimal: "Invalid decimal.",
      InvalidDigit: ({
        radix
      }) => `Expected number in radix ${radix}.`,
      InvalidEscapeSequence: "Bad character escape sequence.",
      InvalidEscapeSequenceTemplate: "Invalid escape sequence in template.",
      InvalidEscapedReservedWord: ({
        reservedWord
      }) => `Escape sequence in keyword ${reservedWord}.`,
      InvalidIdentifier: ({
        identifierName
      }) => `Invalid identifier ${identifierName}.`,
      InvalidLhs: ({
        ancestor
      }) => `Invalid left-hand side in ${toNodeDescription(ancestor)}.`,
      InvalidLhsBinding: ({
        ancestor
      }) => `Binding invalid left-hand side in ${toNodeDescription(ancestor)}.`,
      InvalidLhsOptionalChaining: ({
        ancestor
      }) => `Invalid optional chaining in the left-hand side of ${toNodeDescription(ancestor)}.`,
      InvalidNumber: "Invalid number.",
      InvalidOrMissingExponent: "Floating-point numbers require a valid exponent after the 'e'.",
      InvalidOrUnexpectedToken: ({
        unexpected: unexpected2
      }) => `Unexpected character '${unexpected2}'.`,
      InvalidParenthesizedAssignment: "Invalid parenthesized assignment pattern.",
      InvalidPrivateFieldResolution: ({
        identifierName
      }) => `Private name #${identifierName} is not defined.`,
      InvalidPropertyBindingPattern: "Binding member expression.",
      InvalidRecordProperty: "Only properties and spread elements are allowed in record definitions.",
      InvalidRestAssignmentPattern: "Invalid rest operator's argument.",
      LabelRedeclaration: ({
        labelName
      }) => `Label '${labelName}' is already declared.`,
      LetInLexicalBinding: "'let' is disallowed as a lexically bound name.",
      LineTerminatorBeforeArrow: "No line break is allowed before '=>'.",
      MalformedRegExpFlags: "Invalid regular expression flag.",
      MissingClassName: "A class name is required.",
      MissingEqInAssignment: "Only '=' operator can be used for specifying default value.",
      MissingSemicolon: "Missing semicolon.",
      MissingPlugin: ({
        missingPlugin
      }) => `This experimental syntax requires enabling the parser plugin: ${missingPlugin.map((name) => JSON.stringify(name)).join(", ")}.`,
      MissingOneOfPlugins: ({
        missingPlugin
      }) => `This experimental syntax requires enabling one of the following parser plugin(s): ${missingPlugin.map((name) => JSON.stringify(name)).join(", ")}.`,
      MissingUnicodeEscape: "Expecting Unicode escape sequence \\uXXXX.",
      MixingCoalesceWithLogical: "Nullish coalescing operator(??) requires parens when mixing with logical operators.",
      ModuleAttributeDifferentFromType: "The only accepted module attribute is `type`.",
      ModuleAttributeInvalidValue: "Only string literals are allowed as module attribute values.",
      ModuleAttributesWithDuplicateKeys: ({
        key
      }) => `Duplicate key "${key}" is not allowed in module attributes.`,
      ModuleExportNameHasLoneSurrogate: ({
        surrogateCharCode
      }) => `An export name cannot include a lone surrogate, found '\\u${surrogateCharCode.toString(16)}'.`,
      ModuleExportUndefined: ({
        localName
      }) => `Export '${localName}' is not defined.`,
      MultipleDefaultsInSwitch: "Multiple default clauses.",
      NewlineAfterThrow: "Illegal newline after throw.",
      NoCatchOrFinally: "Missing catch or finally clause.",
      NumberIdentifier: "Identifier directly after number.",
      NumericSeparatorInEscapeSequence: "Numeric separators are not allowed inside unicode escape sequences or hex escape sequences.",
      ObsoleteAwaitStar: "'await*' has been removed from the async functions proposal. Use Promise.all() instead.",
      OptionalChainingNoNew: "Constructors in/after an Optional Chain are not allowed.",
      OptionalChainingNoTemplate: "Tagged Template Literals are not allowed in optionalChain.",
      OverrideOnConstructor: "'override' modifier cannot appear on a constructor declaration.",
      ParamDupe: "Argument name clash.",
      PatternHasAccessor: "Object pattern can't contain getter or setter.",
      PatternHasMethod: "Object pattern can't contain methods.",
      PrivateInExpectedIn: ({
        identifierName
      }) => `Private names are only allowed in property accesses (\`obj.#${identifierName}\`) or in \`in\` expressions (\`#${identifierName} in obj\`).`,
      PrivateNameRedeclaration: ({
        identifierName
      }) => `Duplicate private name #${identifierName}.`,
      RecordExpressionBarIncorrectEndSyntaxType: "Record expressions ending with '|}' are only allowed when the 'syntaxType' option of the 'recordAndTuple' plugin is set to 'bar'.",
      RecordExpressionBarIncorrectStartSyntaxType: "Record expressions starting with '{|' are only allowed when the 'syntaxType' option of the 'recordAndTuple' plugin is set to 'bar'.",
      RecordExpressionHashIncorrectStartSyntaxType: "Record expressions starting with '#{' are only allowed when the 'syntaxType' option of the 'recordAndTuple' plugin is set to 'hash'.",
      RecordNoProto: "'__proto__' is not allowed in Record expressions.",
      RestTrailingComma: "Unexpected trailing comma after rest element.",
      SloppyFunction: "In non-strict mode code, functions can only be declared at top level or inside a block.",
      SloppyFunctionAnnexB: "In non-strict mode code, functions can only be declared at top level, inside a block, or as the body of an if statement.",
      SourcePhaseImportRequiresDefault: 'Only `import source x from "./module"` is valid.',
      StaticPrototype: "Classes may not have static property named prototype.",
      SuperCallNotNewExpression: "Cannot use new with super(...).",
      SuperNotAllowed: "`super()` is only valid inside a class constructor of a subclass. Maybe a typo in the method name ('constructor') or not extending another class?",
      SuperPrivateField: "Private fields can't be accessed on super.",
      TrailingDecorator: "Decorators must be attached to a class element.",
      TupleExpressionBarIncorrectEndSyntaxType: "Tuple expressions ending with '|]' are only allowed when the 'syntaxType' option of the 'recordAndTuple' plugin is set to 'bar'.",
      TupleExpressionBarIncorrectStartSyntaxType: "Tuple expressions starting with '[|' are only allowed when the 'syntaxType' option of the 'recordAndTuple' plugin is set to 'bar'.",
      TupleExpressionHashIncorrectStartSyntaxType: "Tuple expressions starting with '#[' are only allowed when the 'syntaxType' option of the 'recordAndTuple' plugin is set to 'hash'.",
      UnexpectedArgumentPlaceholder: "Unexpected argument placeholder.",
      UnexpectedAwaitAfterPipelineBody: 'Unexpected "await" after pipeline body; await must have parentheses in minimal proposal.',
      UnexpectedDigitAfterHash: "Unexpected digit after hash token.",
      UnexpectedImportExport: "'import' and 'export' may only appear at the top level.",
      UnexpectedKeyword: ({
        keyword
      }) => `Unexpected keyword '${keyword}'.`,
      UnexpectedLeadingDecorator: "Leading decorators must be attached to a class declaration.",
      UnexpectedLexicalDeclaration: "Lexical declaration cannot appear in a single-statement context.",
      UnexpectedNewTarget: "`new.target` can only be used in functions or class properties.",
      UnexpectedNumericSeparator: "A numeric separator is only allowed between two digits.",
      UnexpectedPrivateField: "Unexpected private name.",
      UnexpectedReservedWord: ({
        reservedWord
      }) => `Unexpected reserved word '${reservedWord}'.`,
      UnexpectedSuper: "'super' is only allowed in object methods and classes.",
      UnexpectedToken: ({
        expected,
        unexpected: unexpected2
      }) => `Unexpected token${unexpected2 ? ` '${unexpected2}'.` : ""}${expected ? `, expected "${expected}"` : ""}`,
      UnexpectedTokenUnaryExponentiation: "Illegal expression. Wrap left hand side or entire exponentiation in parentheses.",
      UnexpectedUsingDeclaration: "Using declaration cannot appear in the top level when source type is `script` or in the bare case statement.",
      UnexpectedVoidPattern: "Unexpected void binding.",
      UnsupportedDecoratorExport: "A decorated export must export a class declaration.",
      UnsupportedDefaultExport: "Only expressions, functions or classes are allowed as the `default` export.",
      UnsupportedImport: "`import` can only be used in `import()` or `import.meta`.",
      UnsupportedMetaProperty: ({
        target,
        onlyValidPropertyName
      }) => `The only valid meta property for ${target} is ${target}.${onlyValidPropertyName}.`,
      UnsupportedParameterDecorator: "Decorators cannot be used to decorate parameters.",
      UnsupportedPropertyDecorator: "Decorators cannot be used to decorate object literal properties.",
      UnsupportedSuper: "'super' can only be used with function calls (i.e. super()) or in property accesses (i.e. super.prop or super[prop]).",
      UnterminatedComment: "Unterminated comment.",
      UnterminatedRegExp: "Unterminated regular expression.",
      UnterminatedString: "Unterminated string constant.",
      UnterminatedTemplate: "Unterminated template.",
      UsingDeclarationExport: "Using declaration cannot be exported.",
      UsingDeclarationHasBindingPattern: "Using declaration cannot have destructuring patterns.",
      VarRedeclaration: ({
        identifierName
      }) => `Identifier '${identifierName}' has already been declared.`,
      VoidPatternCatchClauseParam: "A void binding can not be the catch clause parameter. Use `try { ... } catch { ... }` if you want to discard the caught error.",
      VoidPatternInitializer: "A void binding may not have an initializer.",
      YieldBindingIdentifier: "Can not use 'yield' as identifier inside a generator.",
      YieldInParameter: "Yield expression is not allowed in formal parameters.",
      YieldNotInGeneratorFunction: "'yield' is only allowed within generator functions.",
      ZeroDigitNumericSeparator: "Numeric separator can not be used after leading 0."
    };
    var StrictModeErrors = {
      StrictDelete: "Deleting local variable in strict mode.",
      StrictEvalArguments: ({
        referenceName
      }) => `Assigning to '${referenceName}' in strict mode.`,
      StrictEvalArgumentsBinding: ({
        bindingName
      }) => `Binding '${bindingName}' in strict mode.`,
      StrictFunction: "In strict mode code, functions can only be declared at top level or inside a block.",
      StrictNumericEscape: "The only valid numeric escape in strict mode is '\\0'.",
      StrictOctalLiteral: "Legacy octal literals are not allowed in strict mode.",
      StrictWith: "'with' in strict mode."
    };
    var ParseExpressionErrors = {
      ParseExpressionEmptyInput: "Unexpected parseExpression() input: The input is empty or contains only comments.",
      ParseExpressionExpectsEOF: ({
        unexpected: unexpected2
      }) => `Unexpected parseExpression() input: The input should contain exactly one expression, but the first expression is followed by the unexpected character \`${String.fromCodePoint(unexpected2)}\`.`
    };
    var UnparenthesizedPipeBodyDescriptions = /* @__PURE__ */ new Set(["ArrowFunctionExpression", "AssignmentExpression", "ConditionalExpression", "YieldExpression"]);
    var PipelineOperatorErrors = Object.assign({
      PipeBodyIsTighter: "Unexpected yield after pipeline body; any yield expression acting as Hack-style pipe body must be parenthesized due to its loose operator precedence.",
      PipeTopicRequiresHackPipes: 'Topic reference is used, but the pipelineOperator plugin was not passed a "proposal": "hack" or "smart" option.',
      PipeTopicUnbound: "Topic reference is unbound; it must be inside a pipe body.",
      PipeTopicUnconfiguredToken: ({
        token
      }) => `Invalid topic token ${token}. In order to use ${token} as a topic reference, the pipelineOperator plugin must be configured with { "proposal": "hack", "topicToken": "${token}" }.`,
      PipeTopicUnused: "Hack-style pipe body does not contain a topic reference; Hack-style pipes must use topic at least once.",
      PipeUnparenthesizedBody: ({
        type
      }) => `Hack-style pipe body cannot be an unparenthesized ${toNodeDescription({
        type
      })}; please wrap it in parentheses.`
    }, {
      PipelineBodyNoArrow: 'Unexpected arrow "=>" after pipeline body; arrow function in pipeline body must be parenthesized.',
      PipelineBodySequenceExpression: "Pipeline body may not be a comma-separated sequence expression.",
      PipelineHeadSequenceExpression: "Pipeline head should not be a comma-separated sequence expression.",
      PipelineTopicUnused: "Pipeline is in topic style but does not use topic reference.",
      PrimaryTopicNotAllowed: "Topic reference was used in a lexical context without topic binding.",
      PrimaryTopicRequiresSmartPipeline: 'Topic reference is used, but the pipelineOperator plugin was not passed a "proposal": "hack" or "smart" option.'
    });
    var FunctionBindErrors = {
      UnsupportedBind: "Binding should be performed on object property.",
      UnsupportedBindRHS: "The right-hand side of binding can not be super or import."
    };
    var _excluded = ["message"];
    function defineHidden(obj, key, value) {
      Object.defineProperty(obj, key, {
        enumerable: false,
        configurable: true,
        value
      });
    }
    function toParseErrorConstructor({
      toMessage,
      code: code2,
      reasonCode,
      syntaxPlugin
    }) {
      const hasMissingPlugin = reasonCode === "MissingPlugin" || reasonCode === "MissingOneOfPlugins";
      const oldReasonCodes = {
        AccessorCannotDeclareThisParameter: "AccesorCannotDeclareThisParameter",
        AccessorCannotHaveTypeParameters: "AccesorCannotHaveTypeParameters",
        ConstInitializerMustBeStringOrNumericLiteralOrLiteralEnumReference: "ConstInitiailizerMustBeStringOrNumericLiteralOrLiteralEnumReference",
        SetAccessorCannotHaveOptionalParameter: "SetAccesorCannotHaveOptionalParameter",
        SetAccessorCannotHaveRestParameter: "SetAccesorCannotHaveRestParameter",
        SetAccessorCannotHaveReturnType: "SetAccesorCannotHaveReturnType"
      };
      if (oldReasonCodes[reasonCode]) {
        reasonCode = oldReasonCodes[reasonCode];
      }
      return function constructor(loc, details) {
        const error = new SyntaxError();
        error.code = code2;
        error.reasonCode = reasonCode;
        error.loc = loc;
        error.pos = loc.index;
        error.syntaxPlugin = syntaxPlugin;
        if (hasMissingPlugin) {
          error.missingPlugin = details.missingPlugin;
        }
        defineHidden(error, "clone", function clone(overrides = {}) {
          var _overrides$loc;
          const {
            line: line2,
            column,
            index
          } = (_overrides$loc = overrides.loc) != null ? _overrides$loc : loc;
          return constructor(new Position(line2, column, index), Object.assign({}, details, overrides.details));
        });
        defineHidden(error, "details", details);
        Object.defineProperty(error, "message", {
          configurable: true,
          get() {
            const message = `${toMessage(details)} (${loc.line}:${loc.column})`;
            this.message = message;
            return message;
          },
          set(value) {
            Object.defineProperty(this, "message", {
              value,
              writable: true
            });
          }
        });
        return error;
      };
    }
    function ParseErrorEnum(argument, syntaxPlugin) {
      if (Array.isArray(argument)) {
        return (parseErrorTemplates) => ParseErrorEnum(parseErrorTemplates, argument[0]);
      }
      const ParseErrorConstructors = {};
      for (const reasonCode of Object.keys(argument)) {
        const template = argument[reasonCode];
        const _ref = typeof template === "string" ? {
          message: () => template
        } : typeof template === "function" ? {
          message: template
        } : template, {
          message
        } = _ref, rest = _objectWithoutPropertiesLoose(_ref, _excluded);
        const toMessage = typeof message === "string" ? () => message : message;
        ParseErrorConstructors[reasonCode] = toParseErrorConstructor(Object.assign({
          code: "BABEL_PARSER_SYNTAX_ERROR",
          reasonCode,
          toMessage
        }, syntaxPlugin ? {
          syntaxPlugin
        } : {}, rest));
      }
      return ParseErrorConstructors;
    }
    var Errors = Object.assign({}, ParseErrorEnum(ModuleErrors), ParseErrorEnum(StandardErrors), ParseErrorEnum(StrictModeErrors), ParseErrorEnum(ParseExpressionErrors), ParseErrorEnum`pipelineOperator`(PipelineOperatorErrors), ParseErrorEnum`functionBind`(FunctionBindErrors));
    function createDefaultOptions() {
      return {
        sourceType: "script",
        sourceFilename: void 0,
        startIndex: 0,
        startColumn: 0,
        startLine: 1,
        allowAwaitOutsideFunction: false,
        allowReturnOutsideFunction: false,
        allowNewTargetOutsideFunction: false,
        allowImportExportEverywhere: false,
        allowSuperOutsideMethod: false,
        allowUndeclaredExports: false,
        allowYieldOutsideFunction: false,
        plugins: [],
        strictMode: void 0,
        ranges: false,
        tokens: false,
        createImportExpressions: false,
        createParenthesizedExpressions: false,
        errorRecovery: false,
        attachComment: true,
        annexB: true
      };
    }
    function getOptions(opts) {
      const options = createDefaultOptions();
      if (opts == null) {
        return options;
      }
      if (opts.annexB != null && opts.annexB !== false) {
        throw new Error("The `annexB` option can only be set to `false`.");
      }
      for (const key of Object.keys(options)) {
        if (opts[key] != null) options[key] = opts[key];
      }
      if (options.startLine === 1) {
        if (opts.startIndex == null && options.startColumn > 0) {
          options.startIndex = options.startColumn;
        } else if (opts.startColumn == null && options.startIndex > 0) {
          options.startColumn = options.startIndex;
        }
      } else if (opts.startColumn == null || opts.startIndex == null) {
        if (opts.startIndex != null) {
          throw new Error("With a `startLine > 1` you must also specify `startIndex` and `startColumn`.");
        }
      }
      if (options.sourceType === "commonjs") {
        if (opts.allowAwaitOutsideFunction != null) {
          throw new Error("The `allowAwaitOutsideFunction` option cannot be used with `sourceType: 'commonjs'`.");
        }
        if (opts.allowReturnOutsideFunction != null) {
          throw new Error("`sourceType: 'commonjs'` implies `allowReturnOutsideFunction: true`, please remove the `allowReturnOutsideFunction` option or use `sourceType: 'script'`.");
        }
        if (opts.allowNewTargetOutsideFunction != null) {
          throw new Error("`sourceType: 'commonjs'` implies `allowNewTargetOutsideFunction: true`, please remove the `allowNewTargetOutsideFunction` option or use `sourceType: 'script'`.");
        }
      }
      return options;
    }
    var {
      defineProperty
    } = Object;
    var toUnenumerable = (object, key) => {
      if (object) {
        defineProperty(object, key, {
          enumerable: false,
          value: object[key]
        });
      }
    };
    function toESTreeLocation(node) {
      toUnenumerable(node.loc.start, "index");
      toUnenumerable(node.loc.end, "index");
      return node;
    }
    var estree = (superClass) => class ESTreeParserMixin extends superClass {
      parse() {
        const file = toESTreeLocation(super.parse());
        if (this.optionFlags & 256) {
          file.tokens = file.tokens.map(toESTreeLocation);
        }
        return file;
      }
      parseRegExpLiteral({
        pattern,
        flags
      }) {
        let regex = null;
        try {
          regex = new RegExp(pattern, flags);
        } catch (_) {
        }
        const node = this.estreeParseLiteral(regex);
        node.regex = {
          pattern,
          flags
        };
        return node;
      }
      parseBigIntLiteral(value) {
        let bigInt;
        try {
          bigInt = BigInt(value);
        } catch (_unused) {
          bigInt = null;
        }
        const node = this.estreeParseLiteral(bigInt);
        node.bigint = String(node.value || value);
        return node;
      }
      parseDecimalLiteral(value) {
        const decimal = null;
        const node = this.estreeParseLiteral(decimal);
        node.decimal = String(node.value || value);
        return node;
      }
      estreeParseLiteral(value) {
        return this.parseLiteral(value, "Literal");
      }
      parseStringLiteral(value) {
        return this.estreeParseLiteral(value);
      }
      parseNumericLiteral(value) {
        return this.estreeParseLiteral(value);
      }
      parseNullLiteral() {
        return this.estreeParseLiteral(null);
      }
      parseBooleanLiteral(value) {
        return this.estreeParseLiteral(value);
      }
      estreeParseChainExpression(node, endLoc) {
        const chain = this.startNodeAtNode(node);
        chain.expression = node;
        return this.finishNodeAt(chain, "ChainExpression", endLoc);
      }
      directiveToStmt(directive) {
        const expression = directive.value;
        delete directive.value;
        this.castNodeTo(expression, "Literal");
        expression.raw = expression.extra.raw;
        expression.value = expression.extra.expressionValue;
        const stmt = this.castNodeTo(directive, "ExpressionStatement");
        stmt.expression = expression;
        stmt.directive = expression.extra.rawValue;
        delete expression.extra;
        return stmt;
      }
      fillOptionalPropertiesForTSESLint(node) {
      }
      cloneEstreeStringLiteral(node) {
        const {
          start: start2,
          end,
          loc,
          range: range2,
          raw,
          value
        } = node;
        const cloned = Object.create(node.constructor.prototype);
        cloned.type = "Literal";
        cloned.start = start2;
        cloned.end = end;
        cloned.loc = loc;
        cloned.range = range2;
        cloned.raw = raw;
        cloned.value = value;
        return cloned;
      }
      initFunction(node, isAsync) {
        super.initFunction(node, isAsync);
        node.expression = false;
      }
      checkDeclaration(node) {
        if (node != null && this.isObjectProperty(node)) {
          this.checkDeclaration(node.value);
        } else {
          super.checkDeclaration(node);
        }
      }
      getObjectOrClassMethodParams(method) {
        return method.value.params;
      }
      isValidDirective(stmt) {
        var _stmt$expression$extr;
        return stmt.type === "ExpressionStatement" && stmt.expression.type === "Literal" && typeof stmt.expression.value === "string" && !((_stmt$expression$extr = stmt.expression.extra) != null && _stmt$expression$extr.parenthesized);
      }
      parseBlockBody(node, allowDirectives, topLevel, end, afterBlockParse) {
        super.parseBlockBody(node, allowDirectives, topLevel, end, afterBlockParse);
        const directiveStatements = node.directives.map((d) => this.directiveToStmt(d));
        node.body = directiveStatements.concat(node.body);
        delete node.directives;
      }
      parsePrivateName() {
        const node = super.parsePrivateName();
        if (!this.getPluginOption("estree", "classFeatures")) {
          return node;
        }
        return this.convertPrivateNameToPrivateIdentifier(node);
      }
      convertPrivateNameToPrivateIdentifier(node) {
        const name = super.getPrivateNameSV(node);
        delete node.id;
        node.name = name;
        return this.castNodeTo(node, "PrivateIdentifier");
      }
      isPrivateName(node) {
        if (!this.getPluginOption("estree", "classFeatures")) {
          return super.isPrivateName(node);
        }
        return node.type === "PrivateIdentifier";
      }
      getPrivateNameSV(node) {
        if (!this.getPluginOption("estree", "classFeatures")) {
          return super.getPrivateNameSV(node);
        }
        return node.name;
      }
      parseLiteral(value, type) {
        const node = super.parseLiteral(value, type);
        node.raw = node.extra.raw;
        delete node.extra;
        return node;
      }
      parseFunctionBody(node, allowExpression, isMethod = false) {
        super.parseFunctionBody(node, allowExpression, isMethod);
        node.expression = node.body.type !== "BlockStatement";
      }
      parseMethod(node, isGenerator, isAsync, isConstructor, allowDirectSuper, type, inClassScope = false) {
        let funcNode = this.startNode();
        funcNode.kind = node.kind;
        funcNode = super.parseMethod(funcNode, isGenerator, isAsync, isConstructor, allowDirectSuper, type, inClassScope);
        delete funcNode.kind;
        const {
          typeParameters
        } = node;
        if (typeParameters) {
          delete node.typeParameters;
          funcNode.typeParameters = typeParameters;
          this.resetStartLocationFromNode(funcNode, typeParameters);
        }
        const valueNode = this.castNodeTo(funcNode, "FunctionExpression");
        node.value = valueNode;
        if (type === "ClassPrivateMethod") {
          node.computed = false;
        }
        if (type === "ObjectMethod") {
          if (node.kind === "method") {
            node.kind = "init";
          }
          node.shorthand = false;
          return this.finishNode(node, "Property");
        } else {
          return this.finishNode(node, "MethodDefinition");
        }
      }
      nameIsConstructor(key) {
        if (key.type === "Literal") return key.value === "constructor";
        return super.nameIsConstructor(key);
      }
      parseClassProperty(...args) {
        const propertyNode = super.parseClassProperty(...args);
        if (!this.getPluginOption("estree", "classFeatures")) {
          return propertyNode;
        }
        this.castNodeTo(propertyNode, "PropertyDefinition");
        return propertyNode;
      }
      parseClassPrivateProperty(...args) {
        const propertyNode = super.parseClassPrivateProperty(...args);
        if (!this.getPluginOption("estree", "classFeatures")) {
          return propertyNode;
        }
        this.castNodeTo(propertyNode, "PropertyDefinition");
        propertyNode.computed = false;
        return propertyNode;
      }
      parseClassAccessorProperty(node) {
        const accessorPropertyNode = super.parseClassAccessorProperty(node);
        if (!this.getPluginOption("estree", "classFeatures")) {
          return accessorPropertyNode;
        }
        if (accessorPropertyNode.abstract && this.hasPlugin("typescript")) {
          delete accessorPropertyNode.abstract;
          this.castNodeTo(accessorPropertyNode, "TSAbstractAccessorProperty");
        } else {
          this.castNodeTo(accessorPropertyNode, "AccessorProperty");
        }
        return accessorPropertyNode;
      }
      parseObjectProperty(prop, startLoc, isPattern, refExpressionErrors) {
        const node = super.parseObjectProperty(prop, startLoc, isPattern, refExpressionErrors);
        if (node) {
          node.kind = "init";
          this.castNodeTo(node, "Property");
        }
        return node;
      }
      finishObjectProperty(node) {
        node.kind = "init";
        return this.finishNode(node, "Property");
      }
      isValidLVal(type, disallowCallExpression, isUnparenthesizedInAssign, binding) {
        return type === "Property" ? "value" : super.isValidLVal(type, disallowCallExpression, isUnparenthesizedInAssign, binding);
      }
      isAssignable(node, isBinding) {
        if (node != null && this.isObjectProperty(node)) {
          return this.isAssignable(node.value, isBinding);
        }
        return super.isAssignable(node, isBinding);
      }
      toAssignable(node, isLHS = false) {
        if (node != null && this.isObjectProperty(node)) {
          const {
            key,
            value
          } = node;
          if (this.isPrivateName(key)) {
            this.classScope.usePrivateName(this.getPrivateNameSV(key), key.loc.start);
          }
          this.toAssignable(value, isLHS);
        } else {
          super.toAssignable(node, isLHS);
        }
      }
      toAssignableObjectExpressionProp(prop, isLast, isLHS) {
        if (prop.type === "Property" && (prop.kind === "get" || prop.kind === "set")) {
          this.raise(Errors.PatternHasAccessor, prop.key);
        } else if (prop.type === "Property" && prop.method) {
          this.raise(Errors.PatternHasMethod, prop.key);
        } else {
          super.toAssignableObjectExpressionProp(prop, isLast, isLHS);
        }
      }
      finishCallExpression(unfinished, optional) {
        const node = super.finishCallExpression(unfinished, optional);
        if (node.callee.type === "Import") {
          var _ref, _ref2;
          this.castNodeTo(node, "ImportExpression");
          node.source = node.arguments[0];
          node.options = (_ref = node.arguments[1]) != null ? _ref : null;
          node.attributes = (_ref2 = node.arguments[1]) != null ? _ref2 : null;
          delete node.arguments;
          delete node.callee;
        } else if (node.type === "OptionalCallExpression") {
          this.castNodeTo(node, "CallExpression");
        } else {
          node.optional = false;
        }
        return node;
      }
      toReferencedArguments(node) {
        if (node.type === "ImportExpression") {
          return;
        }
        super.toReferencedArguments(node);
      }
      parseExport(unfinished, decorators) {
        const exportStartLoc = this.state.lastTokStartLoc;
        const node = super.parseExport(unfinished, decorators);
        switch (node.type) {
          case "ExportAllDeclaration":
            node.exported = null;
            break;
          case "ExportNamedDeclaration":
            if (node.specifiers.length === 1 && node.specifiers[0].type === "ExportNamespaceSpecifier") {
              this.castNodeTo(node, "ExportAllDeclaration");
              node.exported = node.specifiers[0].exported;
              delete node.specifiers;
            }
          case "ExportDefaultDeclaration":
            {
              var _declaration$decorato;
              const {
                declaration
              } = node;
              if ((declaration == null ? void 0 : declaration.type) === "ClassDeclaration" && ((_declaration$decorato = declaration.decorators) == null ? void 0 : _declaration$decorato.length) > 0 && declaration.start === node.start) {
                this.resetStartLocation(node, exportStartLoc);
              }
            }
            break;
        }
        return node;
      }
      stopParseSubscript(base, state) {
        const node = super.stopParseSubscript(base, state);
        if (state.optionalChainMember) {
          return this.estreeParseChainExpression(node, base.loc.end);
        }
        return node;
      }
      parseMember(base, startLoc, state, computed, optional) {
        const node = super.parseMember(base, startLoc, state, computed, optional);
        if (node.type === "OptionalMemberExpression") {
          this.castNodeTo(node, "MemberExpression");
        } else {
          node.optional = false;
        }
        return node;
      }
      isOptionalMemberExpression(node) {
        if (node.type === "ChainExpression") {
          return node.expression.type === "MemberExpression";
        }
        return super.isOptionalMemberExpression(node);
      }
      hasPropertyAsPrivateName(node) {
        if (node.type === "ChainExpression") {
          node = node.expression;
        }
        return super.hasPropertyAsPrivateName(node);
      }
      isObjectProperty(node) {
        return node.type === "Property" && node.kind === "init" && !node.method;
      }
      isObjectMethod(node) {
        return node.type === "Property" && (node.method || node.kind === "get" || node.kind === "set");
      }
      castNodeTo(node, type) {
        const result = super.castNodeTo(node, type);
        this.fillOptionalPropertiesForTSESLint(result);
        return result;
      }
      cloneIdentifier(node) {
        const cloned = super.cloneIdentifier(node);
        this.fillOptionalPropertiesForTSESLint(cloned);
        return cloned;
      }
      cloneStringLiteral(node) {
        if (node.type === "Literal") {
          return this.cloneEstreeStringLiteral(node);
        }
        return super.cloneStringLiteral(node);
      }
      finishNodeAt(node, type, endLoc) {
        return toESTreeLocation(super.finishNodeAt(node, type, endLoc));
      }
      finishNode(node, type) {
        const result = super.finishNode(node, type);
        this.fillOptionalPropertiesForTSESLint(result);
        return result;
      }
      resetStartLocation(node, startLoc) {
        super.resetStartLocation(node, startLoc);
        toESTreeLocation(node);
      }
      resetEndLocation(node, endLoc = this.state.lastTokEndLoc) {
        super.resetEndLocation(node, endLoc);
        toESTreeLocation(node);
      }
    };
    var TokContext = class {
      constructor(token, preserveSpace) {
        this.token = void 0;
        this.preserveSpace = void 0;
        this.token = token;
        this.preserveSpace = !!preserveSpace;
      }
    };
    var types = {
      brace: new TokContext("{"),
      j_oTag: new TokContext("<tag"),
      j_cTag: new TokContext("</tag"),
      j_expr: new TokContext("<tag>...</tag>", true)
    };
    types.template = new TokContext("`", true);
    var beforeExpr = true;
    var startsExpr = true;
    var isLoop = true;
    var isAssign = true;
    var prefix = true;
    var postfix = true;
    var ExportedTokenType = class {
      constructor(label, conf = {}) {
        this.label = void 0;
        this.keyword = void 0;
        this.beforeExpr = void 0;
        this.startsExpr = void 0;
        this.rightAssociative = void 0;
        this.isLoop = void 0;
        this.isAssign = void 0;
        this.prefix = void 0;
        this.postfix = void 0;
        this.binop = void 0;
        this.label = label;
        this.keyword = conf.keyword;
        this.beforeExpr = !!conf.beforeExpr;
        this.startsExpr = !!conf.startsExpr;
        this.rightAssociative = !!conf.rightAssociative;
        this.isLoop = !!conf.isLoop;
        this.isAssign = !!conf.isAssign;
        this.prefix = !!conf.prefix;
        this.postfix = !!conf.postfix;
        this.binop = conf.binop != null ? conf.binop : null;
        this.updateContext = null;
      }
    };
    var keywords$1 = /* @__PURE__ */ new Map();
    function createKeyword(name, options = {}) {
      options.keyword = name;
      const token = createToken(name, options);
      keywords$1.set(name, token);
      return token;
    }
    function createBinop(name, binop) {
      return createToken(name, {
        beforeExpr,
        binop
      });
    }
    var tokenTypeCounter = -1;
    var tokenTypes = [];
    var tokenLabels = [];
    var tokenBinops = [];
    var tokenBeforeExprs = [];
    var tokenStartsExprs = [];
    var tokenPrefixes = [];
    function createToken(name, options = {}) {
      var _options$binop, _options$beforeExpr, _options$startsExpr, _options$prefix;
      ++tokenTypeCounter;
      tokenLabels.push(name);
      tokenBinops.push((_options$binop = options.binop) != null ? _options$binop : -1);
      tokenBeforeExprs.push((_options$beforeExpr = options.beforeExpr) != null ? _options$beforeExpr : false);
      tokenStartsExprs.push((_options$startsExpr = options.startsExpr) != null ? _options$startsExpr : false);
      tokenPrefixes.push((_options$prefix = options.prefix) != null ? _options$prefix : false);
      tokenTypes.push(new ExportedTokenType(name, options));
      return tokenTypeCounter;
    }
    function createKeywordLike(name, options = {}) {
      var _options$binop2, _options$beforeExpr2, _options$startsExpr2, _options$prefix2;
      ++tokenTypeCounter;
      keywords$1.set(name, tokenTypeCounter);
      tokenLabels.push(name);
      tokenBinops.push((_options$binop2 = options.binop) != null ? _options$binop2 : -1);
      tokenBeforeExprs.push((_options$beforeExpr2 = options.beforeExpr) != null ? _options$beforeExpr2 : false);
      tokenStartsExprs.push((_options$startsExpr2 = options.startsExpr) != null ? _options$startsExpr2 : false);
      tokenPrefixes.push((_options$prefix2 = options.prefix) != null ? _options$prefix2 : false);
      tokenTypes.push(new ExportedTokenType("name", options));
      return tokenTypeCounter;
    }
    var tt = {
      bracketL: createToken("[", {
        beforeExpr,
        startsExpr
      }),
      bracketHashL: createToken("#[", {
        beforeExpr,
        startsExpr
      }),
      bracketBarL: createToken("[|", {
        beforeExpr,
        startsExpr
      }),
      bracketR: createToken("]"),
      bracketBarR: createToken("|]"),
      braceL: createToken("{", {
        beforeExpr,
        startsExpr
      }),
      braceBarL: createToken("{|", {
        beforeExpr,
        startsExpr
      }),
      braceHashL: createToken("#{", {
        beforeExpr,
        startsExpr
      }),
      braceR: createToken("}"),
      braceBarR: createToken("|}"),
      parenL: createToken("(", {
        beforeExpr,
        startsExpr
      }),
      parenR: createToken(")"),
      comma: createToken(",", {
        beforeExpr
      }),
      semi: createToken(";", {
        beforeExpr
      }),
      colon: createToken(":", {
        beforeExpr
      }),
      doubleColon: createToken("::", {
        beforeExpr
      }),
      dot: createToken("."),
      question: createToken("?", {
        beforeExpr
      }),
      questionDot: createToken("?."),
      arrow: createToken("=>", {
        beforeExpr
      }),
      template: createToken("template"),
      ellipsis: createToken("...", {
        beforeExpr
      }),
      backQuote: createToken("`", {
        startsExpr
      }),
      dollarBraceL: createToken("${", {
        beforeExpr,
        startsExpr
      }),
      templateTail: createToken("...`", {
        startsExpr
      }),
      templateNonTail: createToken("...${", {
        beforeExpr,
        startsExpr
      }),
      at: createToken("@"),
      hash: createToken("#", {
        startsExpr
      }),
      interpreterDirective: createToken("#!..."),
      eq: createToken("=", {
        beforeExpr,
        isAssign
      }),
      assign: createToken("_=", {
        beforeExpr,
        isAssign
      }),
      slashAssign: createToken("_=", {
        beforeExpr,
        isAssign
      }),
      xorAssign: createToken("_=", {
        beforeExpr,
        isAssign
      }),
      moduloAssign: createToken("_=", {
        beforeExpr,
        isAssign
      }),
      incDec: createToken("++/--", {
        prefix,
        postfix,
        startsExpr
      }),
      bang: createToken("!", {
        beforeExpr,
        prefix,
        startsExpr
      }),
      tilde: createToken("~", {
        beforeExpr,
        prefix,
        startsExpr
      }),
      doubleCaret: createToken("^^", {
        startsExpr
      }),
      doubleAt: createToken("@@", {
        startsExpr
      }),
      pipeline: createBinop("|>", 0),
      nullishCoalescing: createBinop("??", 1),
      logicalOR: createBinop("||", 1),
      logicalAND: createBinop("&&", 2),
      bitwiseOR: createBinop("|", 3),
      bitwiseXOR: createBinop("^", 4),
      bitwiseAND: createBinop("&", 5),
      equality: createBinop("==/!=/===/!==", 6),
      lt: createBinop("</>/<=/>=", 7),
      gt: createBinop("</>/<=/>=", 7),
      relational: createBinop("</>/<=/>=", 7),
      bitShift: createBinop("<</>>/>>>", 8),
      bitShiftL: createBinop("<</>>/>>>", 8),
      bitShiftR: createBinop("<</>>/>>>", 8),
      plusMin: createToken("+/-", {
        beforeExpr,
        binop: 9,
        prefix,
        startsExpr
      }),
      modulo: createToken("%", {
        binop: 10,
        startsExpr
      }),
      star: createToken("*", {
        binop: 10
      }),
      slash: createBinop("/", 10),
      exponent: createToken("**", {
        beforeExpr,
        binop: 11,
        rightAssociative: true
      }),
      _in: createKeyword("in", {
        beforeExpr,
        binop: 7
      }),
      _instanceof: createKeyword("instanceof", {
        beforeExpr,
        binop: 7
      }),
      _break: createKeyword("break"),
      _case: createKeyword("case", {
        beforeExpr
      }),
      _catch: createKeyword("catch"),
      _continue: createKeyword("continue"),
      _debugger: createKeyword("debugger"),
      _default: createKeyword("default", {
        beforeExpr
      }),
      _else: createKeyword("else", {
        beforeExpr
      }),
      _finally: createKeyword("finally"),
      _function: createKeyword("function", {
        startsExpr
      }),
      _if: createKeyword("if"),
      _return: createKeyword("return", {
        beforeExpr
      }),
      _switch: createKeyword("switch"),
      _throw: createKeyword("throw", {
        beforeExpr,
        prefix,
        startsExpr
      }),
      _try: createKeyword("try"),
      _var: createKeyword("var"),
      _const: createKeyword("const"),
      _with: createKeyword("with"),
      _new: createKeyword("new", {
        beforeExpr,
        startsExpr
      }),
      _this: createKeyword("this", {
        startsExpr
      }),
      _super: createKeyword("super", {
        startsExpr
      }),
      _class: createKeyword("class", {
        startsExpr
      }),
      _extends: createKeyword("extends", {
        beforeExpr
      }),
      _export: createKeyword("export"),
      _import: createKeyword("import", {
        startsExpr
      }),
      _null: createKeyword("null", {
        startsExpr
      }),
      _true: createKeyword("true", {
        startsExpr
      }),
      _false: createKeyword("false", {
        startsExpr
      }),
      _typeof: createKeyword("typeof", {
        beforeExpr,
        prefix,
        startsExpr
      }),
      _void: createKeyword("void", {
        beforeExpr,
        prefix,
        startsExpr
      }),
      _delete: createKeyword("delete", {
        beforeExpr,
        prefix,
        startsExpr
      }),
      _do: createKeyword("do", {
        isLoop,
        beforeExpr
      }),
      _for: createKeyword("for", {
        isLoop
      }),
      _while: createKeyword("while", {
        isLoop
      }),
      _as: createKeywordLike("as", {
        startsExpr
      }),
      _assert: createKeywordLike("assert", {
        startsExpr
      }),
      _async: createKeywordLike("async", {
        startsExpr
      }),
      _await: createKeywordLike("await", {
        startsExpr
      }),
      _defer: createKeywordLike("defer", {
        startsExpr
      }),
      _from: createKeywordLike("from", {
        startsExpr
      }),
      _get: createKeywordLike("get", {
        startsExpr
      }),
      _let: createKeywordLike("let", {
        startsExpr
      }),
      _meta: createKeywordLike("meta", {
        startsExpr
      }),
      _of: createKeywordLike("of", {
        startsExpr
      }),
      _sent: createKeywordLike("sent", {
        startsExpr
      }),
      _set: createKeywordLike("set", {
        startsExpr
      }),
      _source: createKeywordLike("source", {
        startsExpr
      }),
      _static: createKeywordLike("static", {
        startsExpr
      }),
      _using: createKeywordLike("using", {
        startsExpr
      }),
      _yield: createKeywordLike("yield", {
        startsExpr
      }),
      _asserts: createKeywordLike("asserts", {
        startsExpr
      }),
      _checks: createKeywordLike("checks", {
        startsExpr
      }),
      _exports: createKeywordLike("exports", {
        startsExpr
      }),
      _global: createKeywordLike("global", {
        startsExpr
      }),
      _implements: createKeywordLike("implements", {
        startsExpr
      }),
      _intrinsic: createKeywordLike("intrinsic", {
        startsExpr
      }),
      _infer: createKeywordLike("infer", {
        startsExpr
      }),
      _is: createKeywordLike("is", {
        startsExpr
      }),
      _mixins: createKeywordLike("mixins", {
        startsExpr
      }),
      _proto: createKeywordLike("proto", {
        startsExpr
      }),
      _require: createKeywordLike("require", {
        startsExpr
      }),
      _satisfies: createKeywordLike("satisfies", {
        startsExpr
      }),
      _keyof: createKeywordLike("keyof", {
        startsExpr
      }),
      _readonly: createKeywordLike("readonly", {
        startsExpr
      }),
      _unique: createKeywordLike("unique", {
        startsExpr
      }),
      _abstract: createKeywordLike("abstract", {
        startsExpr
      }),
      _declare: createKeywordLike("declare", {
        startsExpr
      }),
      _enum: createKeywordLike("enum", {
        startsExpr
      }),
      _module: createKeywordLike("module", {
        startsExpr
      }),
      _namespace: createKeywordLike("namespace", {
        startsExpr
      }),
      _interface: createKeywordLike("interface", {
        startsExpr
      }),
      _type: createKeywordLike("type", {
        startsExpr
      }),
      _opaque: createKeywordLike("opaque", {
        startsExpr
      }),
      name: createToken("name", {
        startsExpr
      }),
      placeholder: createToken("%%", {
        startsExpr
      }),
      string: createToken("string", {
        startsExpr
      }),
      num: createToken("num", {
        startsExpr
      }),
      bigint: createToken("bigint", {
        startsExpr
      }),
      decimal: createToken("decimal", {
        startsExpr
      }),
      regexp: createToken("regexp", {
        startsExpr
      }),
      privateName: createToken("#name", {
        startsExpr
      }),
      eof: createToken("eof"),
      jsxName: createToken("jsxName"),
      jsxText: createToken("jsxText", {
        beforeExpr
      }),
      jsxTagStart: createToken("jsxTagStart", {
        startsExpr
      }),
      jsxTagEnd: createToken("jsxTagEnd")
    };
    function tokenIsIdentifier(token) {
      return token >= 93 && token <= 133;
    }
    function tokenKeywordOrIdentifierIsKeyword(token) {
      return token <= 92;
    }
    function tokenIsKeywordOrIdentifier(token) {
      return token >= 58 && token <= 133;
    }
    function tokenIsLiteralPropertyName(token) {
      return token >= 58 && token <= 137;
    }
    function tokenComesBeforeExpression(token) {
      return tokenBeforeExprs[token];
    }
    function tokenCanStartExpression(token) {
      return tokenStartsExprs[token];
    }
    function tokenIsAssignment(token) {
      return token >= 29 && token <= 33;
    }
    function tokenIsFlowInterfaceOrTypeOrOpaque(token) {
      return token >= 129 && token <= 131;
    }
    function tokenIsLoop(token) {
      return token >= 90 && token <= 92;
    }
    function tokenIsKeyword(token) {
      return token >= 58 && token <= 92;
    }
    function tokenIsOperator(token) {
      return token >= 39 && token <= 59;
    }
    function tokenIsPostfix(token) {
      return token === 34;
    }
    function tokenIsPrefix(token) {
      return tokenPrefixes[token];
    }
    function tokenIsTSTypeOperator(token) {
      return token >= 121 && token <= 123;
    }
    function tokenIsTSDeclarationStart(token) {
      return token >= 124 && token <= 130;
    }
    function tokenLabelName(token) {
      return tokenLabels[token];
    }
    function tokenOperatorPrecedence(token) {
      return tokenBinops[token];
    }
    function tokenIsRightAssociative(token) {
      return token === 57;
    }
    function tokenIsTemplate(token) {
      return token >= 24 && token <= 25;
    }
    function getExportedToken(token) {
      return tokenTypes[token];
    }
    tokenTypes[8].updateContext = (context) => {
      context.pop();
    };
    tokenTypes[5].updateContext = tokenTypes[7].updateContext = tokenTypes[23].updateContext = (context) => {
      context.push(types.brace);
    };
    tokenTypes[22].updateContext = (context) => {
      if (context[context.length - 1] === types.template) {
        context.pop();
      } else {
        context.push(types.template);
      }
    };
    tokenTypes[143].updateContext = (context) => {
      context.push(types.j_expr, types.j_oTag);
    };
    var nonASCIIidentifierStartChars = "ªµºÀ-ÖØ-öø-ˁˆ-ˑˠ-ˤˬˮͰ-ʹͶͷͺ-ͽͿΆΈ-ΊΌΎ-ΡΣ-ϵϷ-ҁҊ-ԯԱ-Ֆՙՠ-ֈא-תׯ-ײؠ-يٮٯٱ-ۓەۥۦۮۯۺ-ۼۿܐܒ-ܯݍ-ޥޱߊ-ߪߴߵߺࠀ-ࠕࠚࠤࠨࡀ-ࡘࡠ-ࡪࡰ-ࢇࢉ-࢏ࢠ-ࣉऄ-हऽॐक़-ॡॱ-ঀঅ-ঌএঐও-নপ-রলশ-হঽৎড়ঢ়য়-ৡৰৱৼਅ-ਊਏਐਓ-ਨਪ-ਰਲਲ਼ਵਸ਼ਸਹਖ਼-ੜਫ਼ੲ-ੴઅ-ઍએ-ઑઓ-નપ-રલળવ-હઽૐૠૡૹଅ-ଌଏଐଓ-ନପ-ରଲଳଵ-ହଽଡ଼ଢ଼ୟ-ୡୱஃஅ-ஊஎ-ஐஒ-கஙசஜஞடணதந-பம-ஹௐఅ-ఌఎ-ఐఒ-నప-హఽౘ-ౚ౜ౝౠౡಀಅ-ಌಎ-ಐಒ-ನಪ-ಳವ-ಹಽ೜-ೞೠೡೱೲഄ-ഌഎ-ഐഒ-ഺഽൎൔ-ൖൟ-ൡൺ-ൿඅ-ඖක-නඳ-රලව-ෆก-ะาำเ-ๆກຂຄຆ-ຊຌ-ຣລວ-ະາຳຽເ-ໄໆໜ-ໟༀཀ-ཇཉ-ཬྈ-ྌက-ဪဿၐ-ၕၚ-ၝၡၥၦၮ-ၰၵ-ႁႎႠ-ჅჇჍა-ჺჼ-ቈቊ-ቍቐ-ቖቘቚ-ቝበ-ኈኊ-ኍነ-ኰኲ-ኵኸ-ኾዀዂ-ዅወ-ዖዘ-ጐጒ-ጕጘ-ፚᎀ-ᎏᎠ-Ᏽᏸ-ᏽᐁ-ᙬᙯ-ᙿᚁ-ᚚᚠ-ᛪᛮ-ᛸᜀ-ᜑᜟ-ᜱᝀ-ᝑᝠ-ᝬᝮ-ᝰក-ឳៗៜᠠ-ᡸᢀ-ᢨᢪᢰ-ᣵᤀ-ᤞᥐ-ᥭᥰ-ᥴᦀ-ᦫᦰ-ᧉᨀ-ᨖᨠ-ᩔᪧᬅ-ᬳᭅ-ᭌᮃ-ᮠᮮᮯᮺ-ᯥᰀ-ᰣᱍ-ᱏᱚ-ᱽᲀ-ᲊᲐ-ᲺᲽ-Ჿᳩ-ᳬᳮ-ᳳᳵᳶᳺᴀ-ᶿḀ-ἕἘ-Ἕἠ-ὅὈ-Ὅὐ-ὗὙὛὝὟ-ώᾀ-ᾴᾶ-ᾼιῂ-ῄῆ-ῌῐ-ΐῖ-Ίῠ-Ῥῲ-ῴῶ-ῼⁱⁿₐ-ₜℂℇℊ-ℓℕ℘-ℝℤΩℨK-ℹℼ-ℿⅅ-ⅉⅎⅠ-ↈⰀ-ⳤⳫ-ⳮⳲⳳⴀ-ⴥⴧⴭⴰ-ⵧⵯⶀ-ⶖⶠ-ⶦⶨ-ⶮⶰ-ⶶⶸ-ⶾⷀ-ⷆⷈ-ⷎⷐ-ⷖⷘ-ⷞ々-〇〡-〩〱-〵〸-〼ぁ-ゖ゛-ゟァ-ヺー-ヿㄅ-ㄯㄱ-ㆎㆠ-ㆿㇰ-ㇿ㐀-䶿一-ꒌꓐ-ꓽꔀ-ꘌꘐ-ꘟꘪꘫꙀ-ꙮꙿ-ꚝꚠ-ꛯꜗ-ꜟꜢ-ꞈꞋ-Ƛ꟱-ꠁꠃ-ꠅꠇ-ꠊꠌ-ꠢꡀ-ꡳꢂ-ꢳꣲ-ꣷꣻꣽꣾꤊ-ꤥꤰ-ꥆꥠ-ꥼꦄ-ꦲꧏꧠ-ꧤꧦ-ꧯꧺ-ꧾꨀ-ꨨꩀ-ꩂꩄ-ꩋꩠ-ꩶꩺꩾ-ꪯꪱꪵꪶꪹ-ꪽꫀꫂꫛ-ꫝꫠ-ꫪꫲ-ꫴꬁ-ꬆꬉ-ꬎꬑ-ꬖꬠ-ꬦꬨ-ꬮꬰ-ꭚꭜ-ꭩꭰ-ꯢ가-힣ힰ-ퟆퟋ-ퟻ豈-舘並-龎ﬀ-ﬆﬓ-ﬗיִײַ-ﬨשׁ-זּטּ-לּמּנּסּףּפּצּ-ﮱﯓ-ﴽﵐ-ﶏﶒ-ﷇﷰ-ﷻﹰ-ﹴﹶ-ﻼＡ-Ｚａ-ｚｦ-ﾾￂ-ￇￊ-ￏￒ-ￗￚ-ￜ";
    var nonASCIIidentifierChars = "·̀-ͯ·҃-֑҇-ׇֽֿׁׂׅׄؐ-ًؚ-٩ٰۖ-ۜ۟-۪ۤۧۨ-ۭ۰-۹ܑܰ-݊ަ-ް߀-߉߫-߽߳ࠖ-࠙ࠛ-ࠣࠥ-ࠧࠩ-࡙࠭-࡛ࢗ-࢟࣊-ࣣ࣡-ःऺ-़ा-ॏ॑-ॗॢॣ०-९ঁ-ঃ়া-ৄেৈো-্ৗৢৣ০-৯৾ਁ-ਃ਼ਾ-ੂੇੈੋ-੍ੑ੦-ੱੵઁ-ઃ઼ા-ૅે-ૉો-્ૢૣ૦-૯ૺ-૿ଁ-ଃ଼ା-ୄେୈୋ-୍୕-ୗୢୣ୦-୯ஂா-ூெ-ைொ-்ௗ௦-௯ఀ-ఄ఼ా-ౄె-ైొ-్ౕౖౢౣ౦-౯ಁ-ಃ಼ಾ-ೄೆ-ೈೊ-್ೕೖೢೣ೦-೯ೳഀ-ഃ഻഼ാ-ൄെ-ൈൊ-്ൗൢൣ൦-൯ඁ-ඃ්ා-ුූෘ-ෟ෦-෯ෲෳัิ-ฺ็-๎๐-๙ັິ-ຼ່-໎໐-໙༘༙༠-༩༹༵༷༾༿ཱ-྄྆྇ྍ-ྗྙ-ྼ࿆ါ-ှ၀-၉ၖ-ၙၞ-ၠၢ-ၤၧ-ၭၱ-ၴႂ-ႍႏ-ႝ፝-፟፩-፱ᜒ-᜕ᜲ-᜴ᝒᝓᝲᝳ឴-៓៝០-៩᠋-᠍᠏-᠙ᢩᤠ-ᤫᤰ-᤻᥆-᥏᧐-᧚ᨗ-ᨛᩕ-ᩞ᩠-᩿᩼-᪉᪐-᪙᪰-᪽ᪿ-᫝᫠-᫫ᬀ-ᬄ᬴-᭄᭐-᭙᭫-᭳ᮀ-ᮂᮡ-ᮭ᮰-᮹᯦-᯳ᰤ-᰷᱀-᱉᱐-᱙᳐-᳔᳒-᳨᳭᳴᳷-᳹᷀-᷿‌‍‿⁀⁔⃐-⃥⃜⃡-⃰⳯-⵿⳱ⷠ-〪ⷿ-゙゚〯・꘠-꘩꙯ꙴ-꙽ꚞꚟ꛰꛱ꠂ꠆ꠋꠣ-ꠧ꠬ꢀꢁꢴ-ꣅ꣐-꣙꣠-꣱ꣿ-꤉ꤦ-꤭ꥇ-꥓ꦀ-ꦃ꦳-꧀꧐-꧙ꧥ꧰-꧹ꨩ-ꨶꩃꩌꩍ꩐-꩙ꩻ-ꩽꪰꪲ-ꪴꪷꪸꪾ꪿꫁ꫫ-ꫯꫵ꫶ꯣ-ꯪ꯬꯭꯰-꯹ﬞ︀-️︠-︯︳︴﹍-﹏０-９＿･";
    var nonASCIIidentifierStart = new RegExp("[" + nonASCIIidentifierStartChars + "]");
    var nonASCIIidentifier = new RegExp("[" + nonASCIIidentifierStartChars + nonASCIIidentifierChars + "]");
    nonASCIIidentifierStartChars = nonASCIIidentifierChars = null;
    var astralIdentifierStartCodes = [0, 11, 2, 25, 2, 18, 2, 1, 2, 14, 3, 13, 35, 122, 70, 52, 268, 28, 4, 48, 48, 31, 14, 29, 6, 37, 11, 29, 3, 35, 5, 7, 2, 4, 43, 157, 19, 35, 5, 35, 5, 39, 9, 51, 13, 10, 2, 14, 2, 6, 2, 1, 2, 10, 2, 14, 2, 6, 2, 1, 4, 51, 13, 310, 10, 21, 11, 7, 25, 5, 2, 41, 2, 8, 70, 5, 3, 0, 2, 43, 2, 1, 4, 0, 3, 22, 11, 22, 10, 30, 66, 18, 2, 1, 11, 21, 11, 25, 7, 25, 39, 55, 7, 1, 65, 0, 16, 3, 2, 2, 2, 28, 43, 28, 4, 28, 36, 7, 2, 27, 28, 53, 11, 21, 11, 18, 14, 17, 111, 72, 56, 50, 14, 50, 14, 35, 39, 27, 10, 22, 251, 41, 7, 1, 17, 5, 57, 28, 11, 0, 9, 21, 43, 17, 47, 20, 28, 22, 13, 52, 58, 1, 3, 0, 14, 44, 33, 24, 27, 35, 30, 0, 3, 0, 9, 34, 4, 0, 13, 47, 15, 3, 22, 0, 2, 0, 36, 17, 2, 24, 20, 1, 64, 6, 2, 0, 2, 3, 2, 14, 2, 9, 8, 46, 39, 7, 3, 1, 3, 21, 2, 6, 2, 1, 2, 4, 4, 0, 19, 0, 13, 4, 31, 9, 2, 0, 3, 0, 2, 37, 2, 0, 26, 0, 2, 0, 45, 52, 19, 3, 21, 2, 31, 47, 21, 1, 2, 0, 185, 46, 42, 3, 37, 47, 21, 0, 60, 42, 14, 0, 72, 26, 38, 6, 186, 43, 117, 63, 32, 7, 3, 0, 3, 7, 2, 1, 2, 23, 16, 0, 2, 0, 95, 7, 3, 38, 17, 0, 2, 0, 29, 0, 11, 39, 8, 0, 22, 0, 12, 45, 20, 0, 19, 72, 200, 32, 32, 8, 2, 36, 18, 0, 50, 29, 113, 6, 2, 1, 2, 37, 22, 0, 26, 5, 2, 1, 2, 31, 15, 0, 24, 43, 261, 18, 16, 0, 2, 12, 2, 33, 125, 0, 80, 921, 103, 110, 18, 195, 2637, 96, 16, 1071, 18, 5, 26, 3994, 6, 582, 6842, 29, 1763, 568, 8, 30, 18, 78, 18, 29, 19, 47, 17, 3, 32, 20, 6, 18, 433, 44, 212, 63, 33, 24, 3, 24, 45, 74, 6, 0, 67, 12, 65, 1, 2, 0, 15, 4, 10, 7381, 42, 31, 98, 114, 8702, 3, 2, 6, 2, 1, 2, 290, 16, 0, 30, 2, 3, 0, 15, 3, 9, 395, 2309, 106, 6, 12, 4, 8, 8, 9, 5991, 84, 2, 70, 2, 1, 3, 0, 3, 1, 3, 3, 2, 11, 2, 0, 2, 6, 2, 64, 2, 3, 3, 7, 2, 6, 2, 27, 2, 3, 2, 4, 2, 0, 4, 6, 2, 339, 3, 24, 2, 24, 2, 30, 2, 24, 2, 30, 2, 24, 2, 30, 2, 24, 2, 30, 2, 24, 2, 7, 1845, 30, 7, 5, 262, 61, 147, 44, 11, 6, 17, 0, 322, 29, 19, 43, 485, 27, 229, 29, 3, 0, 208, 30, 2, 2, 2, 1, 2, 6, 3, 4, 10, 1, 225, 6, 2, 3, 2, 1, 2, 14, 2, 196, 60, 67, 8, 0, 1205, 3, 2, 26, 2, 1, 2, 0, 3, 0, 2, 9, 2, 3, 2, 0, 2, 0, 7, 0, 5, 0, 2, 0, 2, 0, 2, 2, 2, 1, 2, 0, 3, 0, 2, 0, 2, 0, 2, 0, 2, 0, 2, 1, 2, 0, 3, 3, 2, 6, 2, 3, 2, 3, 2, 0, 2, 9, 2, 16, 6, 2, 2, 4, 2, 16, 4421, 42719, 33, 4381, 3, 5773, 3, 7472, 16, 621, 2467, 541, 1507, 4938, 6, 8489];
    var astralIdentifierCodes = [509, 0, 227, 0, 150, 4, 294, 9, 1368, 2, 2, 1, 6, 3, 41, 2, 5, 0, 166, 1, 574, 3, 9, 9, 7, 9, 32, 4, 318, 1, 78, 5, 71, 10, 50, 3, 123, 2, 54, 14, 32, 10, 3, 1, 11, 3, 46, 10, 8, 0, 46, 9, 7, 2, 37, 13, 2, 9, 6, 1, 45, 0, 13, 2, 49, 13, 9, 3, 2, 11, 83, 11, 7, 0, 3, 0, 158, 11, 6, 9, 7, 3, 56, 1, 2, 6, 3, 1, 3, 2, 10, 0, 11, 1, 3, 6, 4, 4, 68, 8, 2, 0, 3, 0, 2, 3, 2, 4, 2, 0, 15, 1, 83, 17, 10, 9, 5, 0, 82, 19, 13, 9, 214, 6, 3, 8, 28, 1, 83, 16, 16, 9, 82, 12, 9, 9, 7, 19, 58, 14, 5, 9, 243, 14, 166, 9, 71, 5, 2, 1, 3, 3, 2, 0, 2, 1, 13, 9, 120, 6, 3, 6, 4, 0, 29, 9, 41, 6, 2, 3, 9, 0, 10, 10, 47, 15, 199, 7, 137, 9, 54, 7, 2, 7, 17, 9, 57, 21, 2, 13, 123, 5, 4, 0, 2, 1, 2, 6, 2, 0, 9, 9, 49, 4, 2, 1, 2, 4, 9, 9, 55, 9, 266, 3, 10, 1, 2, 0, 49, 6, 4, 4, 14, 10, 5350, 0, 7, 14, 11465, 27, 2343, 9, 87, 9, 39, 4, 60, 6, 26, 9, 535, 9, 470, 0, 2, 54, 8, 3, 82, 0, 12, 1, 19628, 1, 4178, 9, 519, 45, 3, 22, 543, 4, 4, 5, 9, 7, 3, 6, 31, 3, 149, 2, 1418, 49, 513, 54, 5, 49, 9, 0, 15, 0, 23, 4, 2, 14, 1361, 6, 2, 16, 3, 6, 2, 1, 2, 4, 101, 0, 161, 6, 10, 9, 357, 0, 62, 13, 499, 13, 245, 1, 2, 9, 233, 0, 3, 0, 8, 1, 6, 0, 475, 6, 110, 6, 6, 9, 4759, 9, 787719, 239];
    function isInAstralSet(code2, set) {
      let pos = 65536;
      for (let i = 0, length = set.length; i < length; i += 2) {
        pos += set[i];
        if (pos > code2) return false;
        pos += set[i + 1];
        if (pos >= code2) return true;
      }
      return false;
    }
    function isIdentifierStart(code2) {
      if (code2 < 65) return code2 === 36;
      if (code2 <= 90) return true;
      if (code2 < 97) return code2 === 95;
      if (code2 <= 122) return true;
      if (code2 <= 65535) {
        return code2 >= 170 && nonASCIIidentifierStart.test(String.fromCharCode(code2));
      }
      return isInAstralSet(code2, astralIdentifierStartCodes);
    }
    function isIdentifierChar(code2) {
      if (code2 < 48) return code2 === 36;
      if (code2 < 58) return true;
      if (code2 < 65) return false;
      if (code2 <= 90) return true;
      if (code2 < 97) return code2 === 95;
      if (code2 <= 122) return true;
      if (code2 <= 65535) {
        return code2 >= 170 && nonASCIIidentifier.test(String.fromCharCode(code2));
      }
      return isInAstralSet(code2, astralIdentifierStartCodes) || isInAstralSet(code2, astralIdentifierCodes);
    }
    var reservedWords = {
      keyword: ["break", "case", "catch", "continue", "debugger", "default", "do", "else", "finally", "for", "function", "if", "return", "switch", "throw", "try", "var", "const", "while", "with", "new", "this", "super", "class", "extends", "export", "import", "null", "true", "false", "in", "instanceof", "typeof", "void", "delete"],
      strict: ["implements", "interface", "let", "package", "private", "protected", "public", "static", "yield"],
      strictBind: ["eval", "arguments"]
    };
    var keywords = new Set(reservedWords.keyword);
    var reservedWordsStrictSet = new Set(reservedWords.strict);
    var reservedWordsStrictBindSet = new Set(reservedWords.strictBind);
    function isReservedWord(word, inModule) {
      return inModule && word === "await" || word === "enum";
    }
    function isStrictReservedWord(word, inModule) {
      return isReservedWord(word, inModule) || reservedWordsStrictSet.has(word);
    }
    function isStrictBindOnlyReservedWord(word) {
      return reservedWordsStrictBindSet.has(word);
    }
    function isStrictBindReservedWord(word, inModule) {
      return isStrictReservedWord(word, inModule) || isStrictBindOnlyReservedWord(word);
    }
    function isKeyword(word) {
      return keywords.has(word);
    }
    function isIteratorStart(current, next, next2) {
      return current === 64 && next === 64 && isIdentifierStart(next2);
    }
    var reservedWordLikeSet = /* @__PURE__ */ new Set(["break", "case", "catch", "continue", "debugger", "default", "do", "else", "finally", "for", "function", "if", "return", "switch", "throw", "try", "var", "const", "while", "with", "new", "this", "super", "class", "extends", "export", "import", "null", "true", "false", "in", "instanceof", "typeof", "void", "delete", "implements", "interface", "let", "package", "private", "protected", "public", "static", "yield", "eval", "arguments", "enum", "await"]);
    function canBeReservedWord(word) {
      return reservedWordLikeSet.has(word);
    }
    var Scope = class {
      constructor(flags) {
        this.flags = 0;
        this.names = /* @__PURE__ */ new Map();
        this.firstLexicalName = "";
        this.flags = flags;
      }
    };
    var ScopeHandler = class {
      constructor(parser, inModule) {
        this.parser = void 0;
        this.scopeStack = [];
        this.inModule = void 0;
        this.undefinedExports = /* @__PURE__ */ new Map();
        this.parser = parser;
        this.inModule = inModule;
      }
      get inTopLevel() {
        return (this.currentScope().flags & 1) > 0;
      }
      get inFunction() {
        return (this.currentVarScopeFlags() & 2) > 0;
      }
      get allowSuper() {
        return (this.currentThisScopeFlags() & 16) > 0;
      }
      get allowDirectSuper() {
        return (this.currentThisScopeFlags() & 32) > 0;
      }
      get allowNewTarget() {
        return (this.currentThisScopeFlags() & 512) > 0;
      }
      get inClass() {
        return (this.currentThisScopeFlags() & 64) > 0;
      }
      get inClassAndNotInNonArrowFunction() {
        const flags = this.currentThisScopeFlags();
        return (flags & 64) > 0 && (flags & 2) === 0;
      }
      get inStaticBlock() {
        for (let i = this.scopeStack.length - 1; ; i--) {
          const {
            flags
          } = this.scopeStack[i];
          if (flags & 128) {
            return true;
          }
          if (flags & (1667 | 64)) {
            return false;
          }
        }
      }
      get inNonArrowFunction() {
        return (this.currentThisScopeFlags() & 2) > 0;
      }
      get inBareCaseStatement() {
        return (this.currentScope().flags & 256) > 0;
      }
      get treatFunctionsAsVar() {
        return this.treatFunctionsAsVarInScope(this.currentScope());
      }
      createScope(flags) {
        return new Scope(flags);
      }
      enter(flags) {
        this.scopeStack.push(this.createScope(flags));
      }
      exit() {
        const scope = this.scopeStack.pop();
        return scope.flags;
      }
      treatFunctionsAsVarInScope(scope) {
        return !!(scope.flags & (2 | 128) || !this.parser.inModule && scope.flags & 1);
      }
      declareName(name, bindingType, loc) {
        let scope = this.currentScope();
        if (bindingType & 8 || bindingType & 16) {
          this.checkRedeclarationInScope(scope, name, bindingType, loc);
          let type = scope.names.get(name) || 0;
          if (bindingType & 16) {
            type = type | 4;
          } else {
            if (!scope.firstLexicalName) {
              scope.firstLexicalName = name;
            }
            type = type | 2;
          }
          scope.names.set(name, type);
          if (bindingType & 8) {
            this.maybeExportDefined(scope, name);
          }
        } else if (bindingType & 4) {
          for (let i = this.scopeStack.length - 1; i >= 0; --i) {
            scope = this.scopeStack[i];
            this.checkRedeclarationInScope(scope, name, bindingType, loc);
            scope.names.set(name, (scope.names.get(name) || 0) | 1);
            this.maybeExportDefined(scope, name);
            if (scope.flags & 1667) break;
          }
        }
        if (this.parser.inModule && scope.flags & 1) {
          this.undefinedExports.delete(name);
        }
      }
      maybeExportDefined(scope, name) {
        if (this.parser.inModule && scope.flags & 1) {
          this.undefinedExports.delete(name);
        }
      }
      checkRedeclarationInScope(scope, name, bindingType, loc) {
        if (this.isRedeclaredInScope(scope, name, bindingType)) {
          this.parser.raise(Errors.VarRedeclaration, loc, {
            identifierName: name
          });
        }
      }
      isRedeclaredInScope(scope, name, bindingType) {
        if (!(bindingType & 1)) return false;
        if (bindingType & 8) {
          return scope.names.has(name);
        }
        const type = scope.names.get(name) || 0;
        if (bindingType & 16) {
          return (type & 2) > 0 || !this.treatFunctionsAsVarInScope(scope) && (type & 1) > 0;
        }
        return (type & 2) > 0 && !(scope.flags & 8 && scope.firstLexicalName === name) || !this.treatFunctionsAsVarInScope(scope) && (type & 4) > 0;
      }
      checkLocalExport(id) {
        const {
          name
        } = id;
        const topLevelScope = this.scopeStack[0];
        if (!topLevelScope.names.has(name)) {
          this.undefinedExports.set(name, id.loc.start);
        }
      }
      currentScope() {
        return this.scopeStack[this.scopeStack.length - 1];
      }
      currentVarScopeFlags() {
        for (let i = this.scopeStack.length - 1; ; i--) {
          const {
            flags
          } = this.scopeStack[i];
          if (flags & 1667) {
            return flags;
          }
        }
      }
      currentThisScopeFlags() {
        for (let i = this.scopeStack.length - 1; ; i--) {
          const {
            flags
          } = this.scopeStack[i];
          if (flags & (1667 | 64) && !(flags & 4)) {
            return flags;
          }
        }
      }
    };
    var FlowScope = class extends Scope {
      constructor(...args) {
        super(...args);
        this.declareFunctions = /* @__PURE__ */ new Set();
      }
    };
    var FlowScopeHandler = class extends ScopeHandler {
      createScope(flags) {
        return new FlowScope(flags);
      }
      declareName(name, bindingType, loc) {
        const scope = this.currentScope();
        if (bindingType & 2048) {
          this.checkRedeclarationInScope(scope, name, bindingType, loc);
          this.maybeExportDefined(scope, name);
          scope.declareFunctions.add(name);
          return;
        }
        super.declareName(name, bindingType, loc);
      }
      isRedeclaredInScope(scope, name, bindingType) {
        if (super.isRedeclaredInScope(scope, name, bindingType)) return true;
        if (bindingType & 2048 && !scope.declareFunctions.has(name)) {
          const type = scope.names.get(name);
          return (type & 4) > 0 || (type & 2) > 0;
        }
        return false;
      }
      checkLocalExport(id) {
        if (!this.scopeStack[0].declareFunctions.has(id.name)) {
          super.checkLocalExport(id);
        }
      }
    };
    var reservedTypes = /* @__PURE__ */ new Set(["_", "any", "bool", "boolean", "empty", "extends", "false", "interface", "mixed", "null", "number", "static", "string", "true", "typeof", "void"]);
    var FlowErrors = ParseErrorEnum`flow`({
      AmbiguousConditionalArrow: "Ambiguous expression: wrap the arrow functions in parentheses to disambiguate.",
      AmbiguousDeclareModuleKind: "Found both `declare module.exports` and `declare export` in the same module. Modules can only have 1 since they are either an ES module or they are a CommonJS module.",
      AssignReservedType: ({
        reservedType
      }) => `Cannot overwrite reserved type ${reservedType}.`,
      DeclareClassElement: "The `declare` modifier can only appear on class fields.",
      DeclareClassFieldInitializer: "Initializers are not allowed in fields with the `declare` modifier.",
      DuplicateDeclareModuleExports: "Duplicate `declare module.exports` statement.",
      EnumBooleanMemberNotInitialized: ({
        memberName,
        enumName
      }) => `Boolean enum members need to be initialized. Use either \`${memberName} = true,\` or \`${memberName} = false,\` in enum \`${enumName}\`.`,
      EnumDuplicateMemberName: ({
        memberName,
        enumName
      }) => `Enum member names need to be unique, but the name \`${memberName}\` has already been used before in enum \`${enumName}\`.`,
      EnumInconsistentMemberValues: ({
        enumName
      }) => `Enum \`${enumName}\` has inconsistent member initializers. Either use no initializers, or consistently use literals (either booleans, numbers, or strings) for all member initializers.`,
      EnumInvalidExplicitType: ({
        invalidEnumType,
        enumName
      }) => `Enum type \`${invalidEnumType}\` is not valid. Use one of \`boolean\`, \`number\`, \`string\`, or \`symbol\` in enum \`${enumName}\`.`,
      EnumInvalidExplicitTypeUnknownSupplied: ({
        enumName
      }) => `Supplied enum type is not valid. Use one of \`boolean\`, \`number\`, \`string\`, or \`symbol\` in enum \`${enumName}\`.`,
      EnumInvalidMemberInitializerPrimaryType: ({
        enumName,
        memberName,
        explicitType
      }) => `Enum \`${enumName}\` has type \`${explicitType}\`, so the initializer of \`${memberName}\` needs to be a ${explicitType} literal.`,
      EnumInvalidMemberInitializerSymbolType: ({
        enumName,
        memberName
      }) => `Symbol enum members cannot be initialized. Use \`${memberName},\` in enum \`${enumName}\`.`,
      EnumInvalidMemberInitializerUnknownType: ({
        enumName,
        memberName
      }) => `The enum member initializer for \`${memberName}\` needs to be a literal (either a boolean, number, or string) in enum \`${enumName}\`.`,
      EnumInvalidMemberName: ({
        enumName,
        memberName,
        suggestion
      }) => `Enum member names cannot start with lowercase 'a' through 'z'. Instead of using \`${memberName}\`, consider using \`${suggestion}\`, in enum \`${enumName}\`.`,
      EnumNumberMemberNotInitialized: ({
        enumName,
        memberName
      }) => `Number enum members need to be initialized, e.g. \`${memberName} = 1\` in enum \`${enumName}\`.`,
      EnumStringMemberInconsistentlyInitialized: ({
        enumName
      }) => `String enum members need to consistently either all use initializers, or use no initializers, in enum \`${enumName}\`.`,
      GetterMayNotHaveThisParam: "A getter cannot have a `this` parameter.",
      ImportReflectionHasImportType: "An `import module` declaration can not use `type` or `typeof` keyword.",
      ImportTypeShorthandOnlyInPureImport: "The `type` and `typeof` keywords on named imports can only be used on regular `import` statements. It cannot be used with `import type` or `import typeof` statements.",
      InexactInsideExact: "Explicit inexact syntax cannot appear inside an explicit exact object type.",
      InexactInsideNonObject: "Explicit inexact syntax cannot appear in class or interface definitions.",
      InexactVariance: "Explicit inexact syntax cannot have variance.",
      InvalidNonTypeImportInDeclareModule: "Imports within a `declare module` body must always be `import type` or `import typeof`.",
      MissingTypeParamDefault: "Type parameter declaration needs a default, since a preceding type parameter declaration has a default.",
      NestedDeclareModule: "`declare module` cannot be used inside another `declare module`.",
      NestedFlowComment: "Cannot have a flow comment inside another flow comment.",
      PatternIsOptional: Object.assign({
        message: "A binding pattern parameter cannot be optional in an implementation signature."
      }, {
        reasonCode: "OptionalBindingPattern"
      }),
      SetterMayNotHaveThisParam: "A setter cannot have a `this` parameter.",
      SpreadVariance: "Spread properties cannot have variance.",
      ThisParamAnnotationRequired: "A type annotation is required for the `this` parameter.",
      ThisParamBannedInConstructor: "Constructors cannot have a `this` parameter; constructors don't bind `this` like other functions.",
      ThisParamMayNotBeOptional: "The `this` parameter cannot be optional.",
      ThisParamMustBeFirst: "The `this` parameter must be the first function parameter.",
      ThisParamNoDefault: "The `this` parameter may not have a default value.",
      TypeBeforeInitializer: "Type annotations must come before default assignments, e.g. instead of `age = 25: number` use `age: number = 25`.",
      TypeCastInPattern: "The type cast expression is expected to be wrapped with parenthesis.",
      UnexpectedExplicitInexactInObject: "Explicit inexact syntax must appear at the end of an inexact object.",
      UnexpectedReservedType: ({
        reservedType
      }) => `Unexpected reserved type ${reservedType}.`,
      UnexpectedReservedUnderscore: "`_` is only allowed as a type argument to call or new.",
      UnexpectedSpaceBetweenModuloChecks: "Spaces between `%` and `checks` are not allowed here.",
      UnexpectedSpreadType: "Spread operator cannot appear in class or interface definitions.",
      UnexpectedSubtractionOperand: 'Unexpected token, expected "number" or "bigint".',
      UnexpectedTokenAfterTypeParameter: "Expected an arrow function after this type parameter declaration.",
      UnexpectedTypeParameterBeforeAsyncArrowFunction: "Type parameters must come after the async keyword, e.g. instead of `<T> async () => {}`, use `async <T>() => {}`.",
      UnsupportedDeclareExportKind: ({
        unsupportedExportKind,
        suggestion
      }) => `\`declare export ${unsupportedExportKind}\` is not supported. Use \`${suggestion}\` instead.`,
      UnsupportedStatementInDeclareModule: "Only declares and type imports are allowed inside declare module.",
      UnterminatedFlowComment: "Unterminated flow-comment."
    });
    function isEsModuleType(bodyElement) {
      return bodyElement.type === "DeclareExportAllDeclaration" || bodyElement.type === "DeclareExportDeclaration" && (!bodyElement.declaration || bodyElement.declaration.type !== "TypeAlias" && bodyElement.declaration.type !== "InterfaceDeclaration");
    }
    function hasTypeImportKind(node) {
      return node.importKind === "type" || node.importKind === "typeof";
    }
    var exportSuggestions = {
      const: "declare export var",
      let: "declare export var",
      type: "export type",
      interface: "export interface"
    };
    function partition(list, test) {
      const list1 = [];
      const list2 = [];
      for (let i = 0; i < list.length; i++) {
        (test(list[i], i, list) ? list1 : list2).push(list[i]);
      }
      return [list1, list2];
    }
    var FLOW_PRAGMA_REGEX = /\*?\s*@((?:no)?flow)\b/;
    var flow = (superClass) => class FlowParserMixin extends superClass {
      constructor(...args) {
        super(...args);
        this.flowPragma = void 0;
      }
      getScopeHandler() {
        return FlowScopeHandler;
      }
      shouldParseTypes() {
        return this.getPluginOption("flow", "all") || this.flowPragma === "flow";
      }
      finishToken(type, val) {
        if (type !== 134 && type !== 13 && type !== 28) {
          if (this.flowPragma === void 0) {
            this.flowPragma = null;
          }
        }
        super.finishToken(type, val);
      }
      addComment(comment) {
        if (this.flowPragma === void 0) {
          const matches = FLOW_PRAGMA_REGEX.exec(comment.value);
          if (!matches) ;
          else if (matches[1] === "flow") {
            this.flowPragma = "flow";
          } else if (matches[1] === "noflow") {
            this.flowPragma = "noflow";
          } else {
            throw new Error("Unexpected flow pragma");
          }
        }
        super.addComment(comment);
      }
      flowParseTypeInitialiser(tok) {
        const oldInType = this.state.inType;
        this.state.inType = true;
        this.expect(tok || 14);
        const type = this.flowParseType();
        this.state.inType = oldInType;
        return type;
      }
      flowParsePredicate() {
        const node = this.startNode();
        const moduloLoc = this.state.startLoc;
        this.next();
        this.expectContextual(110);
        if (this.state.lastTokStartLoc.index > moduloLoc.index + 1) {
          this.raise(FlowErrors.UnexpectedSpaceBetweenModuloChecks, moduloLoc);
        }
        if (this.eat(10)) {
          node.value = super.parseExpression();
          this.expect(11);
          return this.finishNode(node, "DeclaredPredicate");
        } else {
          return this.finishNode(node, "InferredPredicate");
        }
      }
      flowParseTypeAndPredicateInitialiser() {
        const oldInType = this.state.inType;
        this.state.inType = true;
        this.expect(14);
        let type = null;
        let predicate = null;
        if (this.match(54)) {
          this.state.inType = oldInType;
          predicate = this.flowParsePredicate();
        } else {
          type = this.flowParseType();
          this.state.inType = oldInType;
          if (this.match(54)) {
            predicate = this.flowParsePredicate();
          }
        }
        return [type, predicate];
      }
      flowParseDeclareClass(node) {
        this.next();
        this.flowParseInterfaceish(node, true);
        return this.finishNode(node, "DeclareClass");
      }
      flowParseDeclareFunction(node) {
        this.next();
        const id = node.id = this.parseIdentifier();
        const typeNode = this.startNode();
        const typeContainer = this.startNode();
        if (this.match(47)) {
          typeNode.typeParameters = this.flowParseTypeParameterDeclaration();
        } else {
          typeNode.typeParameters = null;
        }
        this.expect(10);
        const tmp = this.flowParseFunctionTypeParams();
        typeNode.params = tmp.params;
        typeNode.rest = tmp.rest;
        typeNode.this = tmp._this;
        this.expect(11);
        [typeNode.returnType, node.predicate] = this.flowParseTypeAndPredicateInitialiser();
        typeContainer.typeAnnotation = this.finishNode(typeNode, "FunctionTypeAnnotation");
        id.typeAnnotation = this.finishNode(typeContainer, "TypeAnnotation");
        this.resetEndLocation(id);
        this.semicolon();
        this.scope.declareName(node.id.name, 2048, node.id.loc.start);
        return this.finishNode(node, "DeclareFunction");
      }
      flowParseDeclare(node, insideModule) {
        if (this.match(80)) {
          return this.flowParseDeclareClass(node);
        } else if (this.match(68)) {
          return this.flowParseDeclareFunction(node);
        } else if (this.match(74)) {
          return this.flowParseDeclareVariable(node);
        } else if (this.eatContextual(127)) {
          if (this.match(16)) {
            return this.flowParseDeclareModuleExports(node);
          } else {
            if (insideModule) {
              this.raise(FlowErrors.NestedDeclareModule, this.state.lastTokStartLoc);
            }
            return this.flowParseDeclareModule(node);
          }
        } else if (this.isContextual(130)) {
          return this.flowParseDeclareTypeAlias(node);
        } else if (this.isContextual(131)) {
          return this.flowParseDeclareOpaqueType(node);
        } else if (this.isContextual(129)) {
          return this.flowParseDeclareInterface(node);
        } else if (this.match(82)) {
          return this.flowParseDeclareExportDeclaration(node, insideModule);
        }
        throw this.unexpected();
      }
      flowParseDeclareVariable(node) {
        this.next();
        node.id = this.flowParseTypeAnnotatableIdentifier();
        this.scope.declareName(node.id.name, 5, node.id.loc.start);
        this.semicolon();
        return this.finishNode(node, "DeclareVariable");
      }
      flowParseDeclareModule(node) {
        this.scope.enter(0);
        if (this.match(134)) {
          node.id = super.parseExprAtom();
        } else {
          node.id = this.parseIdentifier();
        }
        const bodyNode = node.body = this.startNode();
        const body = bodyNode.body = [];
        this.expect(5);
        while (!this.match(8)) {
          const bodyNode2 = this.startNode();
          if (this.match(83)) {
            this.next();
            if (!this.isContextual(130) && !this.match(87)) {
              this.raise(FlowErrors.InvalidNonTypeImportInDeclareModule, this.state.lastTokStartLoc);
            }
            body.push(super.parseImport(bodyNode2));
          } else {
            this.expectContextual(125, FlowErrors.UnsupportedStatementInDeclareModule);
            body.push(this.flowParseDeclare(bodyNode2, true));
          }
        }
        this.scope.exit();
        this.expect(8);
        this.finishNode(bodyNode, "BlockStatement");
        let kind = null;
        let hasModuleExport = false;
        body.forEach((bodyElement) => {
          if (isEsModuleType(bodyElement)) {
            if (kind === "CommonJS") {
              this.raise(FlowErrors.AmbiguousDeclareModuleKind, bodyElement);
            }
            kind = "ES";
          } else if (bodyElement.type === "DeclareModuleExports") {
            if (hasModuleExport) {
              this.raise(FlowErrors.DuplicateDeclareModuleExports, bodyElement);
            }
            if (kind === "ES") {
              this.raise(FlowErrors.AmbiguousDeclareModuleKind, bodyElement);
            }
            kind = "CommonJS";
            hasModuleExport = true;
          }
        });
        node.kind = kind || "CommonJS";
        return this.finishNode(node, "DeclareModule");
      }
      flowParseDeclareExportDeclaration(node, insideModule) {
        this.expect(82);
        if (this.eat(65)) {
          if (this.match(68) || this.match(80)) {
            node.declaration = this.flowParseDeclare(this.startNode());
          } else {
            node.declaration = this.flowParseType();
            this.semicolon();
          }
          node.default = true;
          return this.finishNode(node, "DeclareExportDeclaration");
        } else {
          if (this.match(75) || this.isLet() || (this.isContextual(130) || this.isContextual(129)) && !insideModule) {
            const label = this.state.value;
            throw this.raise(FlowErrors.UnsupportedDeclareExportKind, this.state.startLoc, {
              unsupportedExportKind: label,
              suggestion: exportSuggestions[label]
            });
          }
          if (this.match(74) || this.match(68) || this.match(80) || this.isContextual(131)) {
            node.declaration = this.flowParseDeclare(this.startNode());
            node.default = false;
            return this.finishNode(node, "DeclareExportDeclaration");
          } else if (this.match(55) || this.match(5) || this.isContextual(129) || this.isContextual(130) || this.isContextual(131)) {
            node = this.parseExport(node, null);
            if (node.type === "ExportNamedDeclaration") {
              node.default = false;
              delete node.exportKind;
              return this.castNodeTo(node, "DeclareExportDeclaration");
            } else {
              return this.castNodeTo(node, "DeclareExportAllDeclaration");
            }
          }
        }
        throw this.unexpected();
      }
      flowParseDeclareModuleExports(node) {
        this.next();
        this.expectContextual(111);
        node.typeAnnotation = this.flowParseTypeAnnotation();
        this.semicolon();
        return this.finishNode(node, "DeclareModuleExports");
      }
      flowParseDeclareTypeAlias(node) {
        this.next();
        const finished = this.flowParseTypeAlias(node);
        this.castNodeTo(finished, "DeclareTypeAlias");
        return finished;
      }
      flowParseDeclareOpaqueType(node) {
        this.next();
        const finished = this.flowParseOpaqueType(node, true);
        this.castNodeTo(finished, "DeclareOpaqueType");
        return finished;
      }
      flowParseDeclareInterface(node) {
        this.next();
        this.flowParseInterfaceish(node, false);
        return this.finishNode(node, "DeclareInterface");
      }
      flowParseInterfaceish(node, isClass) {
        node.id = this.flowParseRestrictedIdentifier(!isClass, true);
        this.scope.declareName(node.id.name, isClass ? 17 : 8201, node.id.loc.start);
        if (this.match(47)) {
          node.typeParameters = this.flowParseTypeParameterDeclaration();
        } else {
          node.typeParameters = null;
        }
        node.extends = [];
        if (this.eat(81)) {
          do {
            node.extends.push(this.flowParseInterfaceExtends());
          } while (!isClass && this.eat(12));
        }
        if (isClass) {
          node.implements = [];
          node.mixins = [];
          if (this.eatContextual(117)) {
            do {
              node.mixins.push(this.flowParseInterfaceExtends());
            } while (this.eat(12));
          }
          if (this.eatContextual(113)) {
            do {
              node.implements.push(this.flowParseInterfaceExtends());
            } while (this.eat(12));
          }
        }
        node.body = this.flowParseObjectType({
          allowStatic: isClass,
          allowExact: false,
          allowSpread: false,
          allowProto: isClass,
          allowInexact: false
        });
      }
      flowParseInterfaceExtends() {
        const node = this.startNode();
        node.id = this.flowParseQualifiedTypeIdentifier();
        if (this.match(47)) {
          node.typeParameters = this.flowParseTypeParameterInstantiation();
        } else {
          node.typeParameters = null;
        }
        return this.finishNode(node, "InterfaceExtends");
      }
      flowParseInterface(node) {
        this.flowParseInterfaceish(node, false);
        return this.finishNode(node, "InterfaceDeclaration");
      }
      checkNotUnderscore(word) {
        if (word === "_") {
          this.raise(FlowErrors.UnexpectedReservedUnderscore, this.state.startLoc);
        }
      }
      checkReservedType(word, startLoc, declaration) {
        if (!reservedTypes.has(word)) return;
        this.raise(declaration ? FlowErrors.AssignReservedType : FlowErrors.UnexpectedReservedType, startLoc, {
          reservedType: word
        });
      }
      flowParseRestrictedIdentifierName(liberal, declaration) {
        this.checkReservedType(this.state.value, this.state.startLoc, declaration);
        return this.parseIdentifierName(liberal);
      }
      flowParseRestrictedIdentifier(liberal, declaration) {
        const node = this.startNode();
        const name = this.flowParseRestrictedIdentifierName(liberal, declaration);
        return this.createIdentifier(node, name);
      }
      flowParseTypeAlias(node) {
        node.id = this.flowParseRestrictedIdentifier(false, true);
        this.scope.declareName(node.id.name, 8201, node.id.loc.start);
        if (this.match(47)) {
          node.typeParameters = this.flowParseTypeParameterDeclaration();
        } else {
          node.typeParameters = null;
        }
        node.right = this.flowParseTypeInitialiser(29);
        this.semicolon();
        return this.finishNode(node, "TypeAlias");
      }
      flowParseOpaqueType(node, declare) {
        this.expectContextual(130);
        node.id = this.flowParseRestrictedIdentifier(true, true);
        this.scope.declareName(node.id.name, 8201, node.id.loc.start);
        if (this.match(47)) {
          node.typeParameters = this.flowParseTypeParameterDeclaration();
        } else {
          node.typeParameters = null;
        }
        node.supertype = null;
        if (this.match(14)) {
          node.supertype = this.flowParseTypeInitialiser(14);
        }
        node.impltype = null;
        if (!declare) {
          node.impltype = this.flowParseTypeInitialiser(29);
        }
        this.semicolon();
        return this.finishNode(node, "OpaqueType");
      }
      flowParseTypeParameterBound() {
        if (this.match(14) || this.isContextual(81)) {
          const node = this.startNode();
          this.next();
          node.typeAnnotation = this.flowParseType();
          return this.finishNode(node, "TypeAnnotation");
        }
      }
      flowParseTypeParameter(requireDefault = false) {
        const nodeStartLoc = this.state.startLoc;
        const node = this.startNode();
        const variance = this.flowParseVariance();
        node.name = this.flowParseRestrictedIdentifierName();
        node.variance = variance;
        node.bound = this.flowParseTypeParameterBound();
        if (this.match(29)) {
          this.eat(29);
          node.default = this.flowParseType();
        } else {
          if (requireDefault) {
            this.raise(FlowErrors.MissingTypeParamDefault, nodeStartLoc);
          }
        }
        return this.finishNode(node, "TypeParameter");
      }
      flowParseTypeParameterDeclaration() {
        const oldInType = this.state.inType;
        const node = this.startNode();
        node.params = [];
        this.state.inType = true;
        if (this.match(47) || this.match(143)) {
          this.next();
        } else {
          this.unexpected();
        }
        let defaultRequired = false;
        do {
          const typeParameter = this.flowParseTypeParameter(defaultRequired);
          node.params.push(typeParameter);
          if (typeParameter.default) {
            defaultRequired = true;
          }
          if (!this.match(48)) {
            this.expect(12);
          }
        } while (!this.match(48));
        this.expect(48);
        this.state.inType = oldInType;
        return this.finishNode(node, "TypeParameterDeclaration");
      }
      flowInTopLevelContext(cb) {
        if (this.curContext() !== types.brace) {
          const oldContext = this.state.context;
          this.state.context = [oldContext[0]];
          try {
            return cb();
          } finally {
            this.state.context = oldContext;
          }
        } else {
          return cb();
        }
      }
      flowParseTypeParameterInstantiationInExpression() {
        if (this.reScan_lt() !== 47) return;
        return this.flowParseTypeParameterInstantiation();
      }
      flowParseTypeParameterInstantiation() {
        const node = this.startNode();
        const oldInType = this.state.inType;
        this.state.inType = true;
        node.params = [];
        this.flowInTopLevelContext(() => {
          this.expect(47);
          const oldNoAnonFunctionType = this.state.noAnonFunctionType;
          this.state.noAnonFunctionType = false;
          while (!this.match(48)) {
            node.params.push(this.flowParseType());
            if (!this.match(48)) {
              this.expect(12);
            }
          }
          this.state.noAnonFunctionType = oldNoAnonFunctionType;
        });
        this.state.inType = oldInType;
        if (!this.state.inType && this.curContext() === types.brace) {
          this.reScan_lt_gt();
        }
        this.expect(48);
        return this.finishNode(node, "TypeParameterInstantiation");
      }
      flowParseTypeParameterInstantiationCallOrNew() {
        if (this.reScan_lt() !== 47) return null;
        const node = this.startNode();
        const oldInType = this.state.inType;
        node.params = [];
        this.state.inType = true;
        this.expect(47);
        while (!this.match(48)) {
          node.params.push(this.flowParseTypeOrImplicitInstantiation());
          if (!this.match(48)) {
            this.expect(12);
          }
        }
        this.expect(48);
        this.state.inType = oldInType;
        return this.finishNode(node, "TypeParameterInstantiation");
      }
      flowParseInterfaceType() {
        const node = this.startNode();
        this.expectContextual(129);
        node.extends = [];
        if (this.eat(81)) {
          do {
            node.extends.push(this.flowParseInterfaceExtends());
          } while (this.eat(12));
        }
        node.body = this.flowParseObjectType({
          allowStatic: false,
          allowExact: false,
          allowSpread: false,
          allowProto: false,
          allowInexact: false
        });
        return this.finishNode(node, "InterfaceTypeAnnotation");
      }
      flowParseObjectPropertyKey() {
        return this.match(135) || this.match(134) ? super.parseExprAtom() : this.parseIdentifier(true);
      }
      flowParseObjectTypeIndexer(node, isStatic, variance) {
        node.static = isStatic;
        if (this.lookahead().type === 14) {
          node.id = this.flowParseObjectPropertyKey();
          node.key = this.flowParseTypeInitialiser();
        } else {
          node.id = null;
          node.key = this.flowParseType();
        }
        this.expect(3);
        node.value = this.flowParseTypeInitialiser();
        node.variance = variance;
        return this.finishNode(node, "ObjectTypeIndexer");
      }
      flowParseObjectTypeInternalSlot(node, isStatic) {
        node.static = isStatic;
        node.id = this.flowParseObjectPropertyKey();
        this.expect(3);
        this.expect(3);
        if (this.match(47) || this.match(10)) {
          node.method = true;
          node.optional = false;
          node.value = this.flowParseObjectTypeMethodish(this.startNodeAt(node.loc.start));
        } else {
          node.method = false;
          if (this.eat(17)) {
            node.optional = true;
          }
          node.value = this.flowParseTypeInitialiser();
        }
        return this.finishNode(node, "ObjectTypeInternalSlot");
      }
      flowParseObjectTypeMethodish(node) {
        node.params = [];
        node.rest = null;
        node.typeParameters = null;
        node.this = null;
        if (this.match(47)) {
          node.typeParameters = this.flowParseTypeParameterDeclaration();
        }
        this.expect(10);
        if (this.match(78)) {
          node.this = this.flowParseFunctionTypeParam(true);
          node.this.name = null;
          if (!this.match(11)) {
            this.expect(12);
          }
        }
        while (!this.match(11) && !this.match(21)) {
          node.params.push(this.flowParseFunctionTypeParam(false));
          if (!this.match(11)) {
            this.expect(12);
          }
        }
        if (this.eat(21)) {
          node.rest = this.flowParseFunctionTypeParam(false);
        }
        this.expect(11);
        node.returnType = this.flowParseTypeInitialiser();
        return this.finishNode(node, "FunctionTypeAnnotation");
      }
      flowParseObjectTypeCallProperty(node, isStatic) {
        const valueNode = this.startNode();
        node.static = isStatic;
        node.value = this.flowParseObjectTypeMethodish(valueNode);
        return this.finishNode(node, "ObjectTypeCallProperty");
      }
      flowParseObjectType({
        allowStatic,
        allowExact,
        allowSpread,
        allowProto,
        allowInexact
      }) {
        const oldInType = this.state.inType;
        this.state.inType = true;
        const nodeStart = this.startNode();
        nodeStart.callProperties = [];
        nodeStart.properties = [];
        nodeStart.indexers = [];
        nodeStart.internalSlots = [];
        let endDelim;
        let exact;
        let inexact = false;
        if (allowExact && this.match(6)) {
          this.expect(6);
          endDelim = 9;
          exact = true;
        } else {
          this.expect(5);
          endDelim = 8;
          exact = false;
        }
        nodeStart.exact = exact;
        while (!this.match(endDelim)) {
          let isStatic = false;
          let protoStartLoc = null;
          let inexactStartLoc = null;
          const node = this.startNode();
          if (allowProto && this.isContextual(118)) {
            const lookahead = this.lookahead();
            if (lookahead.type !== 14 && lookahead.type !== 17) {
              this.next();
              protoStartLoc = this.state.startLoc;
              allowStatic = false;
            }
          }
          if (allowStatic && this.isContextual(106)) {
            const lookahead = this.lookahead();
            if (lookahead.type !== 14 && lookahead.type !== 17) {
              this.next();
              isStatic = true;
            }
          }
          const variance = this.flowParseVariance();
          if (this.eat(0)) {
            if (protoStartLoc != null) {
              this.unexpected(protoStartLoc);
            }
            if (this.eat(0)) {
              if (variance) {
                this.unexpected(variance.loc.start);
              }
              nodeStart.internalSlots.push(this.flowParseObjectTypeInternalSlot(node, isStatic));
            } else {
              nodeStart.indexers.push(this.flowParseObjectTypeIndexer(node, isStatic, variance));
            }
          } else if (this.match(10) || this.match(47)) {
            if (protoStartLoc != null) {
              this.unexpected(protoStartLoc);
            }
            if (variance) {
              this.unexpected(variance.loc.start);
            }
            nodeStart.callProperties.push(this.flowParseObjectTypeCallProperty(node, isStatic));
          } else {
            let kind = "init";
            if (this.isContextual(99) || this.isContextual(104)) {
              const lookahead = this.lookahead();
              if (tokenIsLiteralPropertyName(lookahead.type)) {
                kind = this.state.value;
                this.next();
              }
            }
            const propOrInexact = this.flowParseObjectTypeProperty(node, isStatic, protoStartLoc, variance, kind, allowSpread, allowInexact != null ? allowInexact : !exact);
            if (propOrInexact === null) {
              inexact = true;
              inexactStartLoc = this.state.lastTokStartLoc;
            } else {
              nodeStart.properties.push(propOrInexact);
            }
          }
          this.flowObjectTypeSemicolon();
          if (inexactStartLoc && !this.match(8) && !this.match(9)) {
            this.raise(FlowErrors.UnexpectedExplicitInexactInObject, inexactStartLoc);
          }
        }
        this.expect(endDelim);
        if (allowSpread) {
          nodeStart.inexact = inexact;
        }
        const out = this.finishNode(nodeStart, "ObjectTypeAnnotation");
        this.state.inType = oldInType;
        return out;
      }
      flowParseObjectTypeProperty(node, isStatic, protoStartLoc, variance, kind, allowSpread, allowInexact) {
        if (this.eat(21)) {
          const isInexactToken = this.match(12) || this.match(13) || this.match(8) || this.match(9);
          if (isInexactToken) {
            if (!allowSpread) {
              this.raise(FlowErrors.InexactInsideNonObject, this.state.lastTokStartLoc);
            } else if (!allowInexact) {
              this.raise(FlowErrors.InexactInsideExact, this.state.lastTokStartLoc);
            }
            if (variance) {
              this.raise(FlowErrors.InexactVariance, variance);
            }
            return null;
          }
          if (!allowSpread) {
            this.raise(FlowErrors.UnexpectedSpreadType, this.state.lastTokStartLoc);
          }
          if (protoStartLoc != null) {
            this.unexpected(protoStartLoc);
          }
          if (variance) {
            this.raise(FlowErrors.SpreadVariance, variance);
          }
          node.argument = this.flowParseType();
          return this.finishNode(node, "ObjectTypeSpreadProperty");
        } else {
          node.key = this.flowParseObjectPropertyKey();
          node.static = isStatic;
          node.proto = protoStartLoc != null;
          node.kind = kind;
          let optional = false;
          if (this.match(47) || this.match(10)) {
            node.method = true;
            if (protoStartLoc != null) {
              this.unexpected(protoStartLoc);
            }
            if (variance) {
              this.unexpected(variance.loc.start);
            }
            node.value = this.flowParseObjectTypeMethodish(this.startNodeAt(node.loc.start));
            if (kind === "get" || kind === "set") {
              this.flowCheckGetterSetterParams(node);
            }
            if (!allowSpread && node.key.name === "constructor" && node.value.this) {
              this.raise(FlowErrors.ThisParamBannedInConstructor, node.value.this);
            }
          } else {
            if (kind !== "init") this.unexpected();
            node.method = false;
            if (this.eat(17)) {
              optional = true;
            }
            node.value = this.flowParseTypeInitialiser();
            node.variance = variance;
          }
          node.optional = optional;
          return this.finishNode(node, "ObjectTypeProperty");
        }
      }
      flowCheckGetterSetterParams(property) {
        const paramCount = property.kind === "get" ? 0 : 1;
        const length = property.value.params.length + (property.value.rest ? 1 : 0);
        if (property.value.this) {
          this.raise(property.kind === "get" ? FlowErrors.GetterMayNotHaveThisParam : FlowErrors.SetterMayNotHaveThisParam, property.value.this);
        }
        if (length !== paramCount) {
          this.raise(property.kind === "get" ? Errors.BadGetterArity : Errors.BadSetterArity, property);
        }
        if (property.kind === "set" && property.value.rest) {
          this.raise(Errors.BadSetterRestParameter, property);
        }
      }
      flowObjectTypeSemicolon() {
        if (!this.eat(13) && !this.eat(12) && !this.match(8) && !this.match(9)) {
          this.unexpected();
        }
      }
      flowParseQualifiedTypeIdentifier(startLoc, id) {
        startLoc != null ? startLoc : startLoc = this.state.startLoc;
        let node = id || this.flowParseRestrictedIdentifier(true);
        while (this.eat(16)) {
          const node2 = this.startNodeAt(startLoc);
          node2.qualification = node;
          node2.id = this.flowParseRestrictedIdentifier(true);
          node = this.finishNode(node2, "QualifiedTypeIdentifier");
        }
        return node;
      }
      flowParseGenericType(startLoc, id) {
        const node = this.startNodeAt(startLoc);
        node.typeParameters = null;
        node.id = this.flowParseQualifiedTypeIdentifier(startLoc, id);
        if (this.match(47)) {
          node.typeParameters = this.flowParseTypeParameterInstantiation();
        }
        return this.finishNode(node, "GenericTypeAnnotation");
      }
      flowParseTypeofType() {
        const node = this.startNode();
        this.expect(87);
        node.argument = this.flowParsePrimaryType();
        return this.finishNode(node, "TypeofTypeAnnotation");
      }
      flowParseTupleType() {
        const node = this.startNode();
        node.types = [];
        this.expect(0);
        while (this.state.pos < this.length && !this.match(3)) {
          node.types.push(this.flowParseType());
          if (this.match(3)) break;
          this.expect(12);
        }
        this.expect(3);
        return this.finishNode(node, "TupleTypeAnnotation");
      }
      flowParseFunctionTypeParam(first) {
        let name = null;
        let optional = false;
        let typeAnnotation = null;
        const node = this.startNode();
        const lh = this.lookahead();
        const isThis = this.state.type === 78;
        if (lh.type === 14 || lh.type === 17) {
          if (isThis && !first) {
            this.raise(FlowErrors.ThisParamMustBeFirst, node);
          }
          name = this.parseIdentifier(isThis);
          if (this.eat(17)) {
            optional = true;
            if (isThis) {
              this.raise(FlowErrors.ThisParamMayNotBeOptional, node);
            }
          }
          typeAnnotation = this.flowParseTypeInitialiser();
        } else {
          typeAnnotation = this.flowParseType();
        }
        node.name = name;
        node.optional = optional;
        node.typeAnnotation = typeAnnotation;
        return this.finishNode(node, "FunctionTypeParam");
      }
      reinterpretTypeAsFunctionTypeParam(type) {
        const node = this.startNodeAt(type.loc.start);
        node.name = null;
        node.optional = false;
        node.typeAnnotation = type;
        return this.finishNode(node, "FunctionTypeParam");
      }
      flowParseFunctionTypeParams(params = []) {
        let rest = null;
        let _this = null;
        if (this.match(78)) {
          _this = this.flowParseFunctionTypeParam(true);
          _this.name = null;
          if (!this.match(11)) {
            this.expect(12);
          }
        }
        while (!this.match(11) && !this.match(21)) {
          params.push(this.flowParseFunctionTypeParam(false));
          if (!this.match(11)) {
            this.expect(12);
          }
        }
        if (this.eat(21)) {
          rest = this.flowParseFunctionTypeParam(false);
        }
        return {
          params,
          rest,
          _this
        };
      }
      flowIdentToTypeAnnotation(startLoc, node, id) {
        switch (id.name) {
          case "any":
            return this.finishNode(node, "AnyTypeAnnotation");
          case "bool":
          case "boolean":
            return this.finishNode(node, "BooleanTypeAnnotation");
          case "mixed":
            return this.finishNode(node, "MixedTypeAnnotation");
          case "empty":
            return this.finishNode(node, "EmptyTypeAnnotation");
          case "number":
            return this.finishNode(node, "NumberTypeAnnotation");
          case "string":
            return this.finishNode(node, "StringTypeAnnotation");
          case "symbol":
            return this.finishNode(node, "SymbolTypeAnnotation");
          default:
            this.checkNotUnderscore(id.name);
            return this.flowParseGenericType(startLoc, id);
        }
      }
      flowParsePrimaryType() {
        const startLoc = this.state.startLoc;
        const node = this.startNode();
        let tmp;
        let type;
        let isGroupedType = false;
        const oldNoAnonFunctionType = this.state.noAnonFunctionType;
        switch (this.state.type) {
          case 5:
            return this.flowParseObjectType({
              allowStatic: false,
              allowExact: false,
              allowSpread: true,
              allowProto: false,
              allowInexact: true
            });
          case 6:
            return this.flowParseObjectType({
              allowStatic: false,
              allowExact: true,
              allowSpread: true,
              allowProto: false,
              allowInexact: false
            });
          case 0:
            this.state.noAnonFunctionType = false;
            type = this.flowParseTupleType();
            this.state.noAnonFunctionType = oldNoAnonFunctionType;
            return type;
          case 47: {
            const node2 = this.startNode();
            node2.typeParameters = this.flowParseTypeParameterDeclaration();
            this.expect(10);
            tmp = this.flowParseFunctionTypeParams();
            node2.params = tmp.params;
            node2.rest = tmp.rest;
            node2.this = tmp._this;
            this.expect(11);
            this.expect(19);
            node2.returnType = this.flowParseType();
            return this.finishNode(node2, "FunctionTypeAnnotation");
          }
          case 10: {
            const node2 = this.startNode();
            this.next();
            if (!this.match(11) && !this.match(21)) {
              if (tokenIsIdentifier(this.state.type) || this.match(78)) {
                const token = this.lookahead().type;
                isGroupedType = token !== 17 && token !== 14;
              } else {
                isGroupedType = true;
              }
            }
            if (isGroupedType) {
              this.state.noAnonFunctionType = false;
              type = this.flowParseType();
              this.state.noAnonFunctionType = oldNoAnonFunctionType;
              if (this.state.noAnonFunctionType || !(this.match(12) || this.match(11) && this.lookahead().type === 19)) {
                this.expect(11);
                return type;
              } else {
                this.eat(12);
              }
            }
            if (type) {
              tmp = this.flowParseFunctionTypeParams([this.reinterpretTypeAsFunctionTypeParam(type)]);
            } else {
              tmp = this.flowParseFunctionTypeParams();
            }
            node2.params = tmp.params;
            node2.rest = tmp.rest;
            node2.this = tmp._this;
            this.expect(11);
            this.expect(19);
            node2.returnType = this.flowParseType();
            node2.typeParameters = null;
            return this.finishNode(node2, "FunctionTypeAnnotation");
          }
          case 134:
            return this.parseLiteral(this.state.value, "StringLiteralTypeAnnotation");
          case 85:
          case 86:
            node.value = this.match(85);
            this.next();
            return this.finishNode(node, "BooleanLiteralTypeAnnotation");
          case 53:
            if (this.state.value === "-") {
              this.next();
              if (this.match(135)) {
                return this.parseLiteralAtNode(-this.state.value, "NumberLiteralTypeAnnotation", node);
              }
              if (this.match(136)) {
                return this.parseLiteralAtNode(-this.state.value, "BigIntLiteralTypeAnnotation", node);
              }
              throw this.raise(FlowErrors.UnexpectedSubtractionOperand, this.state.startLoc);
            }
            throw this.unexpected();
          case 135:
            return this.parseLiteral(this.state.value, "NumberLiteralTypeAnnotation");
          case 136:
            return this.parseLiteral(this.state.value, "BigIntLiteralTypeAnnotation");
          case 88:
            this.next();
            return this.finishNode(node, "VoidTypeAnnotation");
          case 84:
            this.next();
            return this.finishNode(node, "NullLiteralTypeAnnotation");
          case 78:
            this.next();
            return this.finishNode(node, "ThisTypeAnnotation");
          case 55:
            this.next();
            return this.finishNode(node, "ExistsTypeAnnotation");
          case 87:
            return this.flowParseTypeofType();
          default:
            if (tokenIsKeyword(this.state.type)) {
              const label = tokenLabelName(this.state.type);
              this.next();
              return super.createIdentifier(node, label);
            } else if (tokenIsIdentifier(this.state.type)) {
              if (this.isContextual(129)) {
                return this.flowParseInterfaceType();
              }
              return this.flowIdentToTypeAnnotation(startLoc, node, this.parseIdentifier());
            }
        }
        throw this.unexpected();
      }
      flowParsePostfixType() {
        const startLoc = this.state.startLoc;
        let type = this.flowParsePrimaryType();
        let seenOptionalIndexedAccess = false;
        while ((this.match(0) || this.match(18)) && !this.canInsertSemicolon()) {
          const node = this.startNodeAt(startLoc);
          const optional = this.eat(18);
          seenOptionalIndexedAccess = seenOptionalIndexedAccess || optional;
          this.expect(0);
          if (!optional && this.match(3)) {
            node.elementType = type;
            this.next();
            type = this.finishNode(node, "ArrayTypeAnnotation");
          } else {
            node.objectType = type;
            node.indexType = this.flowParseType();
            this.expect(3);
            if (seenOptionalIndexedAccess) {
              node.optional = optional;
              type = this.finishNode(node, "OptionalIndexedAccessType");
            } else {
              type = this.finishNode(node, "IndexedAccessType");
            }
          }
        }
        return type;
      }
      flowParsePrefixType() {
        const node = this.startNode();
        if (this.eat(17)) {
          node.typeAnnotation = this.flowParsePrefixType();
          return this.finishNode(node, "NullableTypeAnnotation");
        } else {
          return this.flowParsePostfixType();
        }
      }
      flowParseAnonFunctionWithoutParens() {
        const param = this.flowParsePrefixType();
        if (!this.state.noAnonFunctionType && this.eat(19)) {
          const node = this.startNodeAt(param.loc.start);
          node.params = [this.reinterpretTypeAsFunctionTypeParam(param)];
          node.rest = null;
          node.this = null;
          node.returnType = this.flowParseType();
          node.typeParameters = null;
          return this.finishNode(node, "FunctionTypeAnnotation");
        }
        return param;
      }
      flowParseIntersectionType() {
        const node = this.startNode();
        this.eat(45);
        const type = this.flowParseAnonFunctionWithoutParens();
        node.types = [type];
        while (this.eat(45)) {
          node.types.push(this.flowParseAnonFunctionWithoutParens());
        }
        return node.types.length === 1 ? type : this.finishNode(node, "IntersectionTypeAnnotation");
      }
      flowParseUnionType() {
        const node = this.startNode();
        this.eat(43);
        const type = this.flowParseIntersectionType();
        node.types = [type];
        while (this.eat(43)) {
          node.types.push(this.flowParseIntersectionType());
        }
        return node.types.length === 1 ? type : this.finishNode(node, "UnionTypeAnnotation");
      }
      flowParseType() {
        const oldInType = this.state.inType;
        this.state.inType = true;
        const type = this.flowParseUnionType();
        this.state.inType = oldInType;
        return type;
      }
      flowParseTypeOrImplicitInstantiation() {
        if (this.state.type === 132 && this.state.value === "_") {
          const startLoc = this.state.startLoc;
          const node = this.parseIdentifier();
          return this.flowParseGenericType(startLoc, node);
        } else {
          return this.flowParseType();
        }
      }
      flowParseTypeAnnotation() {
        const node = this.startNode();
        node.typeAnnotation = this.flowParseTypeInitialiser();
        return this.finishNode(node, "TypeAnnotation");
      }
      flowParseTypeAnnotatableIdentifier() {
        const node = this.startNode();
        const name = this.parseIdentifierName();
        if (this.match(14)) {
          node.typeAnnotation = this.flowParseTypeAnnotation();
        }
        return this.createIdentifier(node, name);
      }
      typeCastToParameter(node) {
        node.expression.typeAnnotation = node.typeAnnotation;
        this.resetEndLocation(node.expression, node.typeAnnotation.loc.end);
        return node.expression;
      }
      flowParseVariance() {
        let variance = null;
        if (this.match(53)) {
          variance = this.startNode();
          if (this.state.value === "+") {
            variance.kind = "plus";
          } else {
            variance.kind = "minus";
          }
          this.next();
          return this.finishNode(variance, "Variance");
        }
        return variance;
      }
      parseFunctionBody(node, allowExpressionBody, isMethod = false) {
        if (allowExpressionBody) {
          this.forwardNoArrowParamsConversionAt(node, () => super.parseFunctionBody(node, true, isMethod));
          return;
        }
        super.parseFunctionBody(node, false, isMethod);
      }
      parseFunctionBodyAndFinish(node, type, isMethod = false) {
        if (this.match(14)) {
          const typeNode = this.startNode();
          [typeNode.typeAnnotation, node.predicate] = this.flowParseTypeAndPredicateInitialiser();
          node.returnType = typeNode.typeAnnotation ? this.finishNode(typeNode, "TypeAnnotation") : null;
        }
        return super.parseFunctionBodyAndFinish(node, type, isMethod);
      }
      parseStatementLike(flags) {
        if (this.state.strict && this.isContextual(129)) {
          const lookahead = this.lookahead();
          if (tokenIsKeywordOrIdentifier(lookahead.type)) {
            const node = this.startNode();
            this.next();
            return this.flowParseInterface(node);
          }
        } else if (this.isContextual(126)) {
          const node = this.startNode();
          this.next();
          return this.flowParseEnumDeclaration(node);
        }
        const stmt = super.parseStatementLike(flags);
        if (this.flowPragma === void 0 && !this.isValidDirective(stmt)) {
          this.flowPragma = null;
        }
        return stmt;
      }
      parseExpressionStatement(node, expr, decorators) {
        if (expr.type === "Identifier") {
          if (expr.name === "declare") {
            if (this.match(80) || tokenIsIdentifier(this.state.type) || this.match(68) || this.match(74) || this.match(82)) {
              return this.flowParseDeclare(node);
            }
          } else if (tokenIsIdentifier(this.state.type)) {
            if (expr.name === "interface") {
              return this.flowParseInterface(node);
            } else if (expr.name === "type") {
              return this.flowParseTypeAlias(node);
            } else if (expr.name === "opaque") {
              return this.flowParseOpaqueType(node, false);
            }
          }
        }
        return super.parseExpressionStatement(node, expr, decorators);
      }
      shouldParseExportDeclaration() {
        const {
          type
        } = this.state;
        if (type === 126 || tokenIsFlowInterfaceOrTypeOrOpaque(type)) {
          return !this.state.containsEsc;
        }
        return super.shouldParseExportDeclaration();
      }
      isExportDefaultSpecifier() {
        const {
          type
        } = this.state;
        if (type === 126 || tokenIsFlowInterfaceOrTypeOrOpaque(type)) {
          return this.state.containsEsc;
        }
        return super.isExportDefaultSpecifier();
      }
      parseExportDefaultExpression() {
        if (this.isContextual(126)) {
          const node = this.startNode();
          this.next();
          return this.flowParseEnumDeclaration(node);
        }
        return super.parseExportDefaultExpression();
      }
      parseConditional(expr, startLoc, refExpressionErrors) {
        if (!this.match(17)) return expr;
        if (this.state.maybeInArrowParameters) {
          const nextCh = this.lookaheadCharCode();
          if (nextCh === 44 || nextCh === 61 || nextCh === 58 || nextCh === 41) {
            this.setOptionalParametersError(refExpressionErrors);
            return expr;
          }
        }
        this.expect(17);
        const state = this.state.clone();
        const originalNoArrowAt = this.state.noArrowAt;
        const node = this.startNodeAt(startLoc);
        let {
          consequent,
          failed
        } = this.tryParseConditionalConsequent();
        let [valid, invalid] = this.getArrowLikeExpressions(consequent);
        if (failed || invalid.length > 0) {
          const noArrowAt = [...originalNoArrowAt];
          if (invalid.length > 0) {
            this.state = state;
            this.state.noArrowAt = noArrowAt;
            for (let i = 0; i < invalid.length; i++) {
              noArrowAt.push(invalid[i].start);
            }
            ({
              consequent,
              failed
            } = this.tryParseConditionalConsequent());
            [valid, invalid] = this.getArrowLikeExpressions(consequent);
          }
          if (failed && valid.length > 1) {
            this.raise(FlowErrors.AmbiguousConditionalArrow, state.startLoc);
          }
          if (failed && valid.length === 1) {
            this.state = state;
            noArrowAt.push(valid[0].start);
            this.state.noArrowAt = noArrowAt;
            ({
              consequent,
              failed
            } = this.tryParseConditionalConsequent());
          }
        }
        this.getArrowLikeExpressions(consequent, true);
        this.state.noArrowAt = originalNoArrowAt;
        this.expect(14);
        node.test = expr;
        node.consequent = consequent;
        node.alternate = this.forwardNoArrowParamsConversionAt(node, () => this.parseMaybeAssign(void 0, void 0));
        return this.finishNode(node, "ConditionalExpression");
      }
      tryParseConditionalConsequent() {
        this.state.noArrowParamsConversionAt.push(this.state.start);
        const consequent = this.parseMaybeAssignAllowIn();
        const failed = !this.match(14);
        this.state.noArrowParamsConversionAt.pop();
        return {
          consequent,
          failed
        };
      }
      getArrowLikeExpressions(node, disallowInvalid) {
        const stack = [node];
        const arrows = [];
        while (stack.length !== 0) {
          const node2 = stack.pop();
          if (node2.type === "ArrowFunctionExpression") {
            if (node2.typeParameters || !node2.returnType) {
              this.finishArrowValidation(node2);
            } else {
              arrows.push(node2);
            }
            if (node2.body.type !== "BlockStatement") {
              stack.push(node2.body);
            }
          } else if (node2.type === "ConditionalExpression") {
            stack.push(node2.consequent);
            stack.push(node2.alternate);
          }
        }
        if (disallowInvalid) {
          arrows.forEach((node2) => this.finishArrowValidation(node2));
          return [arrows, []];
        }
        return partition(arrows, (node2) => node2.params.every((param) => this.isAssignable(param, true)));
      }
      finishArrowValidation(node) {
        var _node$extra;
        this.toAssignableList(node.params, (_node$extra = node.extra) == null ? void 0 : _node$extra.trailingCommaLoc, false);
        this.scope.enter(514 | 4);
        super.checkParams(node, false, true);
        this.scope.exit();
      }
      forwardNoArrowParamsConversionAt(node, parse7) {
        let result;
        if (this.state.noArrowParamsConversionAt.includes(this.offsetToSourcePos(node.start))) {
          this.state.noArrowParamsConversionAt.push(this.state.start);
          result = parse7();
          this.state.noArrowParamsConversionAt.pop();
        } else {
          result = parse7();
        }
        return result;
      }
      parseParenItem(node, startLoc) {
        const newNode = super.parseParenItem(node, startLoc);
        if (this.eat(17)) {
          newNode.optional = true;
          this.resetEndLocation(node);
        }
        if (this.match(14)) {
          const typeCastNode = this.startNodeAt(startLoc);
          typeCastNode.expression = newNode;
          typeCastNode.typeAnnotation = this.flowParseTypeAnnotation();
          return this.finishNode(typeCastNode, "TypeCastExpression");
        }
        return newNode;
      }
      assertModuleNodeAllowed(node) {
        if (node.type === "ImportDeclaration" && (node.importKind === "type" || node.importKind === "typeof") || node.type === "ExportNamedDeclaration" && node.exportKind === "type" || node.type === "ExportAllDeclaration" && node.exportKind === "type") {
          return;
        }
        super.assertModuleNodeAllowed(node);
      }
      parseExportDeclaration(node) {
        if (this.isContextual(130)) {
          node.exportKind = "type";
          const declarationNode = this.startNode();
          this.next();
          if (this.match(5)) {
            node.specifiers = this.parseExportSpecifiers(true);
            super.parseExportFrom(node);
            return null;
          } else {
            return this.flowParseTypeAlias(declarationNode);
          }
        } else if (this.isContextual(131)) {
          node.exportKind = "type";
          const declarationNode = this.startNode();
          this.next();
          return this.flowParseOpaqueType(declarationNode, false);
        } else if (this.isContextual(129)) {
          node.exportKind = "type";
          const declarationNode = this.startNode();
          this.next();
          return this.flowParseInterface(declarationNode);
        } else if (this.isContextual(126)) {
          node.exportKind = "value";
          const declarationNode = this.startNode();
          this.next();
          return this.flowParseEnumDeclaration(declarationNode);
        } else {
          return super.parseExportDeclaration(node);
        }
      }
      eatExportStar(node) {
        if (super.eatExportStar(node)) return true;
        if (this.isContextual(130) && this.lookahead().type === 55) {
          node.exportKind = "type";
          this.next();
          this.next();
          return true;
        }
        return false;
      }
      maybeParseExportNamespaceSpecifier(node) {
        const {
          startLoc
        } = this.state;
        const hasNamespace = super.maybeParseExportNamespaceSpecifier(node);
        if (hasNamespace && node.exportKind === "type") {
          this.unexpected(startLoc);
        }
        return hasNamespace;
      }
      parseClassId(node, isStatement, optionalId) {
        super.parseClassId(node, isStatement, optionalId);
        if (this.match(47)) {
          node.typeParameters = this.flowParseTypeParameterDeclaration();
        }
      }
      parseClassMember(classBody, member, state) {
        const {
          startLoc
        } = this.state;
        if (this.isContextual(125)) {
          if (super.parseClassMemberFromModifier(classBody, member)) {
            return;
          }
          member.declare = true;
        }
        super.parseClassMember(classBody, member, state);
        if (member.declare) {
          if (member.type !== "ClassProperty" && member.type !== "ClassPrivateProperty" && member.type !== "PropertyDefinition") {
            this.raise(FlowErrors.DeclareClassElement, startLoc);
          } else if (member.value) {
            this.raise(FlowErrors.DeclareClassFieldInitializer, member.value);
          }
        }
      }
      isIterator(word) {
        return word === "iterator" || word === "asyncIterator";
      }
      readIterator() {
        const word = super.readWord1();
        const fullWord = "@@" + word;
        if (!this.isIterator(word) || !this.state.inType) {
          this.raise(Errors.InvalidIdentifier, this.state.curPosition(), {
            identifierName: fullWord
          });
        }
        this.finishToken(132, fullWord);
      }
      getTokenFromCode(code2) {
        const next = this.input.charCodeAt(this.state.pos + 1);
        if (code2 === 123 && next === 124) {
          this.finishOp(6, 2);
        } else if (this.state.inType && (code2 === 62 || code2 === 60)) {
          this.finishOp(code2 === 62 ? 48 : 47, 1);
        } else if (this.state.inType && code2 === 63) {
          if (next === 46) {
            this.finishOp(18, 2);
          } else {
            this.finishOp(17, 1);
          }
        } else if (isIteratorStart(code2, next, this.input.charCodeAt(this.state.pos + 2))) {
          this.state.pos += 2;
          this.readIterator();
        } else {
          super.getTokenFromCode(code2);
        }
      }
      isAssignable(node, isBinding) {
        if (node.type === "TypeCastExpression") {
          return this.isAssignable(node.expression, isBinding);
        } else {
          return super.isAssignable(node, isBinding);
        }
      }
      toAssignable(node, isLHS = false) {
        if (!isLHS && node.type === "AssignmentExpression" && node.left.type === "TypeCastExpression") {
          node.left = this.typeCastToParameter(node.left);
        }
        super.toAssignable(node, isLHS);
      }
      toAssignableList(exprList, trailingCommaLoc, isLHS) {
        for (let i = 0; i < exprList.length; i++) {
          const expr = exprList[i];
          if ((expr == null ? void 0 : expr.type) === "TypeCastExpression") {
            exprList[i] = this.typeCastToParameter(expr);
          }
        }
        super.toAssignableList(exprList, trailingCommaLoc, isLHS);
      }
      toReferencedList(exprList, isParenthesizedExpr) {
        for (let i = 0; i < exprList.length; i++) {
          var _expr$extra;
          const expr = exprList[i];
          if (expr && expr.type === "TypeCastExpression" && !((_expr$extra = expr.extra) != null && _expr$extra.parenthesized) && (exprList.length > 1 || !isParenthesizedExpr)) {
            this.raise(FlowErrors.TypeCastInPattern, expr.typeAnnotation);
          }
        }
        return exprList;
      }
      parseArrayLike(close2, isTuple, refExpressionErrors) {
        const node = super.parseArrayLike(close2, isTuple, refExpressionErrors);
        if (refExpressionErrors != null && !this.state.maybeInArrowParameters) {
          this.toReferencedList(node.elements);
        }
        return node;
      }
      isValidLVal(type, disallowCallExpression, isParenthesized, binding) {
        return type === "TypeCastExpression" || super.isValidLVal(type, disallowCallExpression, isParenthesized, binding);
      }
      parseClassProperty(node) {
        if (this.match(14)) {
          node.typeAnnotation = this.flowParseTypeAnnotation();
        }
        return super.parseClassProperty(node);
      }
      parseClassPrivateProperty(node) {
        if (this.match(14)) {
          node.typeAnnotation = this.flowParseTypeAnnotation();
        }
        return super.parseClassPrivateProperty(node);
      }
      isClassMethod() {
        return this.match(47) || super.isClassMethod();
      }
      isClassProperty() {
        return this.match(14) || super.isClassProperty();
      }
      isNonstaticConstructor(method) {
        return !this.match(14) && super.isNonstaticConstructor(method);
      }
      pushClassMethod(classBody, method, isGenerator, isAsync, isConstructor, allowsDirectSuper) {
        if (method.variance) {
          this.unexpected(method.variance.loc.start);
        }
        delete method.variance;
        if (this.match(47)) {
          method.typeParameters = this.flowParseTypeParameterDeclaration();
        }
        super.pushClassMethod(classBody, method, isGenerator, isAsync, isConstructor, allowsDirectSuper);
        if (method.params && isConstructor) {
          const params = method.params;
          if (params.length > 0 && this.isThisParam(params[0])) {
            this.raise(FlowErrors.ThisParamBannedInConstructor, method);
          }
        } else if (method.type === "MethodDefinition" && isConstructor && method.value.params) {
          const params = method.value.params;
          if (params.length > 0 && this.isThisParam(params[0])) {
            this.raise(FlowErrors.ThisParamBannedInConstructor, method);
          }
        }
      }
      pushClassPrivateMethod(classBody, method, isGenerator, isAsync) {
        if (method.variance) {
          this.unexpected(method.variance.loc.start);
        }
        delete method.variance;
        if (this.match(47)) {
          method.typeParameters = this.flowParseTypeParameterDeclaration();
        }
        super.pushClassPrivateMethod(classBody, method, isGenerator, isAsync);
      }
      parseClassSuper(node) {
        super.parseClassSuper(node);
        if (node.superClass && (this.match(47) || this.match(51))) {
          node.superTypeParameters = this.flowParseTypeParameterInstantiationInExpression();
        }
        if (this.isContextual(113)) {
          this.next();
          const implemented = node.implements = [];
          do {
            const node2 = this.startNode();
            node2.id = this.flowParseRestrictedIdentifier(true);
            if (this.match(47)) {
              node2.typeParameters = this.flowParseTypeParameterInstantiation();
            } else {
              node2.typeParameters = null;
            }
            implemented.push(this.finishNode(node2, "ClassImplements"));
          } while (this.eat(12));
        }
      }
      checkGetterSetterParams(method) {
        super.checkGetterSetterParams(method);
        const params = this.getObjectOrClassMethodParams(method);
        if (params.length > 0) {
          const param = params[0];
          if (this.isThisParam(param) && method.kind === "get") {
            this.raise(FlowErrors.GetterMayNotHaveThisParam, param);
          } else if (this.isThisParam(param)) {
            this.raise(FlowErrors.SetterMayNotHaveThisParam, param);
          }
        }
      }
      parsePropertyNamePrefixOperator(node) {
        node.variance = this.flowParseVariance();
      }
      parseObjPropValue(prop, startLoc, isGenerator, isAsync, isPattern, isAccessor, refExpressionErrors) {
        if (prop.variance) {
          this.unexpected(prop.variance.loc.start);
        }
        delete prop.variance;
        let typeParameters;
        if (this.match(47) && !isAccessor) {
          typeParameters = this.flowParseTypeParameterDeclaration();
          if (!this.match(10)) this.unexpected();
        }
        const result = super.parseObjPropValue(prop, startLoc, isGenerator, isAsync, isPattern, isAccessor, refExpressionErrors);
        if (typeParameters) {
          (result.value || result).typeParameters = typeParameters;
        }
        return result;
      }
      parseFunctionParamType(param) {
        if (this.eat(17)) {
          if (param.type !== "Identifier") {
            this.raise(FlowErrors.PatternIsOptional, param);
          }
          if (this.isThisParam(param)) {
            this.raise(FlowErrors.ThisParamMayNotBeOptional, param);
          }
          param.optional = true;
        }
        if (this.match(14)) {
          param.typeAnnotation = this.flowParseTypeAnnotation();
        } else if (this.isThisParam(param)) {
          this.raise(FlowErrors.ThisParamAnnotationRequired, param);
        }
        if (this.match(29) && this.isThisParam(param)) {
          this.raise(FlowErrors.ThisParamNoDefault, param);
        }
        this.resetEndLocation(param);
        return param;
      }
      parseMaybeDefault(startLoc, left) {
        const node = super.parseMaybeDefault(startLoc, left);
        if (node.type === "AssignmentPattern" && node.typeAnnotation && node.right.start < node.typeAnnotation.start) {
          this.raise(FlowErrors.TypeBeforeInitializer, node.typeAnnotation);
        }
        return node;
      }
      checkImportReflection(node) {
        super.checkImportReflection(node);
        if (node.module && node.importKind !== "value") {
          this.raise(FlowErrors.ImportReflectionHasImportType, node.specifiers[0].loc.start);
        }
      }
      parseImportSpecifierLocal(node, specifier, type) {
        specifier.local = hasTypeImportKind(node) ? this.flowParseRestrictedIdentifier(true, true) : this.parseIdentifier();
        node.specifiers.push(this.finishImportSpecifier(specifier, type));
      }
      isPotentialImportPhase(isExport) {
        if (super.isPotentialImportPhase(isExport)) return true;
        if (this.isContextual(130)) {
          if (!isExport) return true;
          const ch = this.lookaheadCharCode();
          return ch === 123 || ch === 42;
        }
        return !isExport && this.isContextual(87);
      }
      applyImportPhase(node, isExport, phase, loc) {
        super.applyImportPhase(node, isExport, phase, loc);
        if (isExport) {
          if (!phase && this.match(65)) {
            return;
          }
          node.exportKind = phase === "type" ? phase : "value";
        } else {
          if (phase === "type" && this.match(55)) this.unexpected();
          node.importKind = phase === "type" || phase === "typeof" ? phase : "value";
        }
      }
      parseImportSpecifier(specifier, importedIsString, isInTypeOnlyImport, isMaybeTypeOnly, bindingType) {
        const firstIdent = specifier.imported;
        let specifierTypeKind = null;
        if (firstIdent.type === "Identifier") {
          if (firstIdent.name === "type") {
            specifierTypeKind = "type";
          } else if (firstIdent.name === "typeof") {
            specifierTypeKind = "typeof";
          }
        }
        let isBinding = false;
        if (this.isContextual(93) && !this.isLookaheadContextual("as")) {
          const as_ident = this.parseIdentifier(true);
          if (specifierTypeKind !== null && !tokenIsKeywordOrIdentifier(this.state.type)) {
            specifier.imported = as_ident;
            specifier.importKind = specifierTypeKind;
            specifier.local = this.cloneIdentifier(as_ident);
          } else {
            specifier.imported = firstIdent;
            specifier.importKind = null;
            specifier.local = this.parseIdentifier();
          }
        } else {
          if (specifierTypeKind !== null && tokenIsKeywordOrIdentifier(this.state.type)) {
            specifier.imported = this.parseIdentifier(true);
            specifier.importKind = specifierTypeKind;
          } else {
            if (importedIsString) {
              throw this.raise(Errors.ImportBindingIsString, specifier, {
                importName: firstIdent.value
              });
            }
            specifier.imported = firstIdent;
            specifier.importKind = null;
          }
          if (this.eatContextual(93)) {
            specifier.local = this.parseIdentifier();
          } else {
            isBinding = true;
            specifier.local = this.cloneIdentifier(specifier.imported);
          }
        }
        const specifierIsTypeImport = hasTypeImportKind(specifier);
        if (isInTypeOnlyImport && specifierIsTypeImport) {
          this.raise(FlowErrors.ImportTypeShorthandOnlyInPureImport, specifier);
        }
        if (isInTypeOnlyImport || specifierIsTypeImport) {
          this.checkReservedType(specifier.local.name, specifier.local.loc.start, true);
        }
        if (isBinding && !isInTypeOnlyImport && !specifierIsTypeImport) {
          this.checkReservedWord(specifier.local.name, specifier.loc.start, true, true);
        }
        return this.finishImportSpecifier(specifier, "ImportSpecifier");
      }
      parseBindingAtom() {
        switch (this.state.type) {
          case 78:
            return this.parseIdentifier(true);
          default:
            return super.parseBindingAtom();
        }
      }
      parseFunctionParams(node, isConstructor) {
        const kind = node.kind;
        if (kind !== "get" && kind !== "set" && this.match(47)) {
          node.typeParameters = this.flowParseTypeParameterDeclaration();
        }
        super.parseFunctionParams(node, isConstructor);
      }
      parseVarId(decl, kind) {
        super.parseVarId(decl, kind);
        if (this.match(14)) {
          decl.id.typeAnnotation = this.flowParseTypeAnnotation();
          this.resetEndLocation(decl.id);
        }
      }
      parseAsyncArrowFromCallExpression(node, call) {
        if (this.match(14)) {
          const oldNoAnonFunctionType = this.state.noAnonFunctionType;
          this.state.noAnonFunctionType = true;
          node.returnType = this.flowParseTypeAnnotation();
          this.state.noAnonFunctionType = oldNoAnonFunctionType;
        }
        return super.parseAsyncArrowFromCallExpression(node, call);
      }
      shouldParseAsyncArrow() {
        return this.match(14) || super.shouldParseAsyncArrow();
      }
      parseMaybeAssign(refExpressionErrors, afterLeftParse) {
        var _jsx;
        let state = null;
        let jsx2;
        if (this.hasPlugin("jsx") && (this.match(143) || this.match(47))) {
          state = this.state.clone();
          jsx2 = this.tryParse(() => super.parseMaybeAssign(refExpressionErrors, afterLeftParse), state);
          if (!jsx2.error) return jsx2.node;
          const {
            context
          } = this.state;
          const currentContext = context[context.length - 1];
          if (currentContext === types.j_oTag || currentContext === types.j_expr) {
            context.pop();
          }
        }
        if ((_jsx = jsx2) != null && _jsx.error || this.match(47)) {
          var _jsx2, _jsx3;
          state = state || this.state.clone();
          let typeParameters;
          const arrow = this.tryParse((abort) => {
            var _arrowExpression$extr;
            typeParameters = this.flowParseTypeParameterDeclaration();
            const arrowExpression2 = this.forwardNoArrowParamsConversionAt(typeParameters, () => {
              const result = super.parseMaybeAssign(refExpressionErrors, afterLeftParse);
              this.resetStartLocationFromNode(result, typeParameters);
              return result;
            });
            if ((_arrowExpression$extr = arrowExpression2.extra) != null && _arrowExpression$extr.parenthesized) abort();
            const expr = this.maybeUnwrapTypeCastExpression(arrowExpression2);
            if (expr.type !== "ArrowFunctionExpression") abort();
            expr.typeParameters = typeParameters;
            this.resetStartLocationFromNode(expr, typeParameters);
            return arrowExpression2;
          }, state);
          let arrowExpression = null;
          if (arrow.node && this.maybeUnwrapTypeCastExpression(arrow.node).type === "ArrowFunctionExpression") {
            if (!arrow.error && !arrow.aborted) {
              if (arrow.node.async) {
                this.raise(FlowErrors.UnexpectedTypeParameterBeforeAsyncArrowFunction, typeParameters);
              }
              return arrow.node;
            }
            arrowExpression = arrow.node;
          }
          if ((_jsx2 = jsx2) != null && _jsx2.node) {
            this.state = jsx2.failState;
            return jsx2.node;
          }
          if (arrowExpression) {
            this.state = arrow.failState;
            return arrowExpression;
          }
          if ((_jsx3 = jsx2) != null && _jsx3.thrown) throw jsx2.error;
          if (arrow.thrown) throw arrow.error;
          throw this.raise(FlowErrors.UnexpectedTokenAfterTypeParameter, typeParameters);
        }
        return super.parseMaybeAssign(refExpressionErrors, afterLeftParse);
      }
      parseArrow(node) {
        if (this.match(14)) {
          const result = this.tryParse(() => {
            const oldNoAnonFunctionType = this.state.noAnonFunctionType;
            this.state.noAnonFunctionType = true;
            const typeNode = this.startNode();
            [typeNode.typeAnnotation, node.predicate] = this.flowParseTypeAndPredicateInitialiser();
            this.state.noAnonFunctionType = oldNoAnonFunctionType;
            if (this.canInsertSemicolon()) this.unexpected();
            if (!this.match(19)) this.unexpected();
            return typeNode;
          });
          if (result.thrown) return null;
          if (result.error) this.state = result.failState;
          node.returnType = result.node.typeAnnotation ? this.finishNode(result.node, "TypeAnnotation") : null;
        }
        return super.parseArrow(node);
      }
      shouldParseArrow(params) {
        return this.match(14) || super.shouldParseArrow(params);
      }
      setArrowFunctionParameters(node, params) {
        if (this.state.noArrowParamsConversionAt.includes(this.offsetToSourcePos(node.start))) {
          node.params = params;
        } else {
          super.setArrowFunctionParameters(node, params);
        }
      }
      checkParams(node, allowDuplicates, isArrowFunction, strictModeChanged = true) {
        if (isArrowFunction && this.state.noArrowParamsConversionAt.includes(this.offsetToSourcePos(node.start))) {
          return;
        }
        for (let i = 0; i < node.params.length; i++) {
          if (this.isThisParam(node.params[i]) && i > 0) {
            this.raise(FlowErrors.ThisParamMustBeFirst, node.params[i]);
          }
        }
        super.checkParams(node, allowDuplicates, isArrowFunction, strictModeChanged);
      }
      parseParenAndDistinguishExpression(canBeArrow) {
        return super.parseParenAndDistinguishExpression(canBeArrow && !this.state.noArrowAt.includes(this.sourceToOffsetPos(this.state.start)));
      }
      parseSubscripts(base, startLoc, noCalls) {
        if (base.type === "Identifier" && base.name === "async" && this.state.noArrowAt.includes(startLoc.index)) {
          this.next();
          const node = this.startNodeAt(startLoc);
          node.callee = base;
          node.arguments = super.parseCallExpressionArguments();
          base = this.finishNode(node, "CallExpression");
        } else if (base.type === "Identifier" && base.name === "async" && this.match(47)) {
          const state = this.state.clone();
          const arrow = this.tryParse((abort) => this.parseAsyncArrowWithTypeParameters(startLoc) || abort(), state);
          if (!arrow.error && !arrow.aborted) return arrow.node;
          const result = this.tryParse(() => super.parseSubscripts(base, startLoc, noCalls), state);
          if (result.node && !result.error) return result.node;
          if (arrow.node) {
            this.state = arrow.failState;
            return arrow.node;
          }
          if (result.node) {
            this.state = result.failState;
            return result.node;
          }
          throw arrow.error || result.error;
        }
        return super.parseSubscripts(base, startLoc, noCalls);
      }
      parseSubscript(base, startLoc, noCalls, subscriptState) {
        if (this.match(18) && this.isLookaheadToken_lt()) {
          subscriptState.optionalChainMember = true;
          if (noCalls) {
            subscriptState.stop = true;
            return base;
          }
          this.next();
          const node = this.startNodeAt(startLoc);
          node.callee = base;
          node.typeArguments = this.flowParseTypeParameterInstantiationInExpression();
          this.expect(10);
          node.arguments = this.parseCallExpressionArguments();
          node.optional = true;
          return this.finishCallExpression(node, true);
        } else if (!noCalls && this.shouldParseTypes() && (this.match(47) || this.match(51))) {
          const node = this.startNodeAt(startLoc);
          node.callee = base;
          const result = this.tryParse(() => {
            node.typeArguments = this.flowParseTypeParameterInstantiationCallOrNew();
            this.expect(10);
            node.arguments = super.parseCallExpressionArguments();
            if (subscriptState.optionalChainMember) {
              node.optional = false;
            }
            return this.finishCallExpression(node, subscriptState.optionalChainMember);
          });
          if (result.node) {
            if (result.error) this.state = result.failState;
            return result.node;
          }
        }
        return super.parseSubscript(base, startLoc, noCalls, subscriptState);
      }
      parseNewCallee(node) {
        super.parseNewCallee(node);
        let targs = null;
        if (this.shouldParseTypes() && this.match(47)) {
          targs = this.tryParse(() => this.flowParseTypeParameterInstantiationCallOrNew()).node;
        }
        node.typeArguments = targs;
      }
      parseAsyncArrowWithTypeParameters(startLoc) {
        const node = this.startNodeAt(startLoc);
        this.parseFunctionParams(node, false);
        if (!this.parseArrow(node)) return;
        return super.parseArrowExpression(node, void 0, true);
      }
      readToken_mult_modulo(code2) {
        const next = this.input.charCodeAt(this.state.pos + 1);
        if (code2 === 42 && next === 47 && this.state.hasFlowComment) {
          this.state.hasFlowComment = false;
          this.state.pos += 2;
          this.nextToken();
          return;
        }
        super.readToken_mult_modulo(code2);
      }
      readToken_pipe_amp(code2) {
        const next = this.input.charCodeAt(this.state.pos + 1);
        if (code2 === 124 && next === 125) {
          this.finishOp(9, 2);
          return;
        }
        super.readToken_pipe_amp(code2);
      }
      parseTopLevel(file, program) {
        const fileNode = super.parseTopLevel(file, program);
        if (this.state.hasFlowComment) {
          this.raise(FlowErrors.UnterminatedFlowComment, this.state.curPosition());
        }
        return fileNode;
      }
      skipBlockComment() {
        if (this.hasPlugin("flowComments") && this.skipFlowComment()) {
          if (this.state.hasFlowComment) {
            throw this.raise(FlowErrors.NestedFlowComment, this.state.startLoc);
          }
          this.hasFlowCommentCompletion();
          const commentSkip = this.skipFlowComment();
          if (commentSkip) {
            this.state.pos += commentSkip;
            this.state.hasFlowComment = true;
          }
          return;
        }
        return super.skipBlockComment(this.state.hasFlowComment ? "*-/" : "*/");
      }
      skipFlowComment() {
        const {
          pos
        } = this.state;
        let shiftToFirstNonWhiteSpace = 2;
        while ([32, 9].includes(this.input.charCodeAt(pos + shiftToFirstNonWhiteSpace))) {
          shiftToFirstNonWhiteSpace++;
        }
        const ch2 = this.input.charCodeAt(shiftToFirstNonWhiteSpace + pos);
        const ch3 = this.input.charCodeAt(shiftToFirstNonWhiteSpace + pos + 1);
        if (ch2 === 58 && ch3 === 58) {
          return shiftToFirstNonWhiteSpace + 2;
        }
        if (this.input.slice(shiftToFirstNonWhiteSpace + pos, shiftToFirstNonWhiteSpace + pos + 12) === "flow-include") {
          return shiftToFirstNonWhiteSpace + 12;
        }
        if (ch2 === 58 && ch3 !== 58) {
          return shiftToFirstNonWhiteSpace;
        }
        return false;
      }
      hasFlowCommentCompletion() {
        const end = this.input.indexOf("*/", this.state.pos);
        if (end === -1) {
          throw this.raise(Errors.UnterminatedComment, this.state.curPosition());
        }
      }
      flowEnumErrorBooleanMemberNotInitialized(loc, {
        enumName,
        memberName
      }) {
        this.raise(FlowErrors.EnumBooleanMemberNotInitialized, loc, {
          memberName,
          enumName
        });
      }
      flowEnumErrorInvalidMemberInitializer(loc, enumContext) {
        return this.raise(!enumContext.explicitType ? FlowErrors.EnumInvalidMemberInitializerUnknownType : enumContext.explicitType === "symbol" ? FlowErrors.EnumInvalidMemberInitializerSymbolType : FlowErrors.EnumInvalidMemberInitializerPrimaryType, loc, enumContext);
      }
      flowEnumErrorNumberMemberNotInitialized(loc, details) {
        this.raise(FlowErrors.EnumNumberMemberNotInitialized, loc, details);
      }
      flowEnumErrorStringMemberInconsistentlyInitialized(node, details) {
        this.raise(FlowErrors.EnumStringMemberInconsistentlyInitialized, node, details);
      }
      flowEnumMemberInit() {
        const startLoc = this.state.startLoc;
        const endOfInit = () => this.match(12) || this.match(8);
        switch (this.state.type) {
          case 135: {
            const literal = this.parseNumericLiteral(this.state.value);
            if (endOfInit()) {
              return {
                type: "number",
                loc: literal.loc.start,
                value: literal
              };
            }
            return {
              type: "invalid",
              loc: startLoc
            };
          }
          case 134: {
            const literal = this.parseStringLiteral(this.state.value);
            if (endOfInit()) {
              return {
                type: "string",
                loc: literal.loc.start,
                value: literal
              };
            }
            return {
              type: "invalid",
              loc: startLoc
            };
          }
          case 85:
          case 86: {
            const literal = this.parseBooleanLiteral(this.match(85));
            if (endOfInit()) {
              return {
                type: "boolean",
                loc: literal.loc.start,
                value: literal
              };
            }
            return {
              type: "invalid",
              loc: startLoc
            };
          }
          default:
            return {
              type: "invalid",
              loc: startLoc
            };
        }
      }
      flowEnumMemberRaw() {
        const loc = this.state.startLoc;
        const id = this.parseIdentifier(true);
        const init = this.eat(29) ? this.flowEnumMemberInit() : {
          type: "none",
          loc
        };
        return {
          id,
          init
        };
      }
      flowEnumCheckExplicitTypeMismatch(loc, context, expectedType) {
        const {
          explicitType
        } = context;
        if (explicitType === null) {
          return;
        }
        if (explicitType !== expectedType) {
          this.flowEnumErrorInvalidMemberInitializer(loc, context);
        }
      }
      flowEnumMembers({
        enumName,
        explicitType
      }) {
        const seenNames = /* @__PURE__ */ new Set();
        const members = {
          booleanMembers: [],
          numberMembers: [],
          stringMembers: [],
          defaultedMembers: []
        };
        let hasUnknownMembers = false;
        while (!this.match(8)) {
          if (this.eat(21)) {
            hasUnknownMembers = true;
            break;
          }
          const memberNode = this.startNode();
          const {
            id,
            init
          } = this.flowEnumMemberRaw();
          const memberName = id.name;
          if (memberName === "") {
            continue;
          }
          if (/^[a-z]/.test(memberName)) {
            this.raise(FlowErrors.EnumInvalidMemberName, id, {
              memberName,
              suggestion: memberName[0].toUpperCase() + memberName.slice(1),
              enumName
            });
          }
          if (seenNames.has(memberName)) {
            this.raise(FlowErrors.EnumDuplicateMemberName, id, {
              memberName,
              enumName
            });
          }
          seenNames.add(memberName);
          const context = {
            enumName,
            explicitType,
            memberName
          };
          memberNode.id = id;
          switch (init.type) {
            case "boolean": {
              this.flowEnumCheckExplicitTypeMismatch(init.loc, context, "boolean");
              memberNode.init = init.value;
              members.booleanMembers.push(this.finishNode(memberNode, "EnumBooleanMember"));
              break;
            }
            case "number": {
              this.flowEnumCheckExplicitTypeMismatch(init.loc, context, "number");
              memberNode.init = init.value;
              members.numberMembers.push(this.finishNode(memberNode, "EnumNumberMember"));
              break;
            }
            case "string": {
              this.flowEnumCheckExplicitTypeMismatch(init.loc, context, "string");
              memberNode.init = init.value;
              members.stringMembers.push(this.finishNode(memberNode, "EnumStringMember"));
              break;
            }
            case "invalid": {
              throw this.flowEnumErrorInvalidMemberInitializer(init.loc, context);
            }
            case "none": {
              switch (explicitType) {
                case "boolean":
                  this.flowEnumErrorBooleanMemberNotInitialized(init.loc, context);
                  break;
                case "number":
                  this.flowEnumErrorNumberMemberNotInitialized(init.loc, context);
                  break;
                default:
                  members.defaultedMembers.push(this.finishNode(memberNode, "EnumDefaultedMember"));
              }
            }
          }
          if (!this.match(8)) {
            this.expect(12);
          }
        }
        return {
          members,
          hasUnknownMembers
        };
      }
      flowEnumStringMembers(initializedMembers, defaultedMembers, {
        enumName
      }) {
        if (initializedMembers.length === 0) {
          return defaultedMembers;
        } else if (defaultedMembers.length === 0) {
          return initializedMembers;
        } else if (defaultedMembers.length > initializedMembers.length) {
          for (const member of initializedMembers) {
            this.flowEnumErrorStringMemberInconsistentlyInitialized(member, {
              enumName
            });
          }
          return defaultedMembers;
        } else {
          for (const member of defaultedMembers) {
            this.flowEnumErrorStringMemberInconsistentlyInitialized(member, {
              enumName
            });
          }
          return initializedMembers;
        }
      }
      flowEnumParseExplicitType({
        enumName
      }) {
        if (!this.eatContextual(102)) return null;
        if (!tokenIsIdentifier(this.state.type)) {
          throw this.raise(FlowErrors.EnumInvalidExplicitTypeUnknownSupplied, this.state.startLoc, {
            enumName
          });
        }
        const {
          value
        } = this.state;
        this.next();
        if (value !== "boolean" && value !== "number" && value !== "string" && value !== "symbol") {
          this.raise(FlowErrors.EnumInvalidExplicitType, this.state.startLoc, {
            enumName,
            invalidEnumType: value
          });
        }
        return value;
      }
      flowEnumBody(node, id) {
        const enumName = id.name;
        const nameLoc = id.loc.start;
        const explicitType = this.flowEnumParseExplicitType({
          enumName
        });
        this.expect(5);
        const {
          members,
          hasUnknownMembers
        } = this.flowEnumMembers({
          enumName,
          explicitType
        });
        node.hasUnknownMembers = hasUnknownMembers;
        switch (explicitType) {
          case "boolean":
            node.explicitType = true;
            node.members = members.booleanMembers;
            this.expect(8);
            return this.finishNode(node, "EnumBooleanBody");
          case "number":
            node.explicitType = true;
            node.members = members.numberMembers;
            this.expect(8);
            return this.finishNode(node, "EnumNumberBody");
          case "string":
            node.explicitType = true;
            node.members = this.flowEnumStringMembers(members.stringMembers, members.defaultedMembers, {
              enumName
            });
            this.expect(8);
            return this.finishNode(node, "EnumStringBody");
          case "symbol":
            node.members = members.defaultedMembers;
            this.expect(8);
            return this.finishNode(node, "EnumSymbolBody");
          default: {
            const empty = () => {
              node.members = [];
              this.expect(8);
              return this.finishNode(node, "EnumStringBody");
            };
            node.explicitType = false;
            const boolsLen = members.booleanMembers.length;
            const numsLen = members.numberMembers.length;
            const strsLen = members.stringMembers.length;
            const defaultedLen = members.defaultedMembers.length;
            if (!boolsLen && !numsLen && !strsLen && !defaultedLen) {
              return empty();
            } else if (!boolsLen && !numsLen) {
              node.members = this.flowEnumStringMembers(members.stringMembers, members.defaultedMembers, {
                enumName
              });
              this.expect(8);
              return this.finishNode(node, "EnumStringBody");
            } else if (!numsLen && !strsLen && boolsLen >= defaultedLen) {
              for (const member of members.defaultedMembers) {
                this.flowEnumErrorBooleanMemberNotInitialized(member.loc.start, {
                  enumName,
                  memberName: member.id.name
                });
              }
              node.members = members.booleanMembers;
              this.expect(8);
              return this.finishNode(node, "EnumBooleanBody");
            } else if (!boolsLen && !strsLen && numsLen >= defaultedLen) {
              for (const member of members.defaultedMembers) {
                this.flowEnumErrorNumberMemberNotInitialized(member.loc.start, {
                  enumName,
                  memberName: member.id.name
                });
              }
              node.members = members.numberMembers;
              this.expect(8);
              return this.finishNode(node, "EnumNumberBody");
            } else {
              this.raise(FlowErrors.EnumInconsistentMemberValues, nameLoc, {
                enumName
              });
              return empty();
            }
          }
        }
      }
      flowParseEnumDeclaration(node) {
        const id = this.parseIdentifier();
        node.id = id;
        node.body = this.flowEnumBody(this.startNode(), id);
        return this.finishNode(node, "EnumDeclaration");
      }
      jsxParseOpeningElementAfterName(node) {
        if (this.shouldParseTypes()) {
          if (this.match(47) || this.match(51)) {
            node.typeArguments = this.flowParseTypeParameterInstantiationInExpression();
          }
        }
        return super.jsxParseOpeningElementAfterName(node);
      }
      isLookaheadToken_lt() {
        const next = this.nextTokenStart();
        if (this.input.charCodeAt(next) === 60) {
          const afterNext = this.input.charCodeAt(next + 1);
          return afterNext !== 60 && afterNext !== 61;
        }
        return false;
      }
      reScan_lt_gt() {
        const {
          type
        } = this.state;
        if (type === 47) {
          this.state.pos -= 1;
          this.readToken_lt();
        } else if (type === 48) {
          this.state.pos -= 1;
          this.readToken_gt();
        }
      }
      reScan_lt() {
        const {
          type
        } = this.state;
        if (type === 51) {
          this.state.pos -= 2;
          this.finishOp(47, 1);
          return 47;
        }
        return type;
      }
      maybeUnwrapTypeCastExpression(node) {
        return node.type === "TypeCastExpression" ? node.expression : node;
      }
    };
    var entities = {
      __proto__: null,
      quot: '"',
      amp: "&",
      apos: "'",
      lt: "<",
      gt: ">",
      nbsp: " ",
      iexcl: "¡",
      cent: "¢",
      pound: "£",
      curren: "¤",
      yen: "¥",
      brvbar: "¦",
      sect: "§",
      uml: "¨",
      copy: "©",
      ordf: "ª",
      laquo: "«",
      not: "¬",
      shy: "­",
      reg: "®",
      macr: "¯",
      deg: "°",
      plusmn: "±",
      sup2: "²",
      sup3: "³",
      acute: "´",
      micro: "µ",
      para: "¶",
      middot: "·",
      cedil: "¸",
      sup1: "¹",
      ordm: "º",
      raquo: "»",
      frac14: "¼",
      frac12: "½",
      frac34: "¾",
      iquest: "¿",
      Agrave: "À",
      Aacute: "Á",
      Acirc: "Â",
      Atilde: "Ã",
      Auml: "Ä",
      Aring: "Å",
      AElig: "Æ",
      Ccedil: "Ç",
      Egrave: "È",
      Eacute: "É",
      Ecirc: "Ê",
      Euml: "Ë",
      Igrave: "Ì",
      Iacute: "Í",
      Icirc: "Î",
      Iuml: "Ï",
      ETH: "Ð",
      Ntilde: "Ñ",
      Ograve: "Ò",
      Oacute: "Ó",
      Ocirc: "Ô",
      Otilde: "Õ",
      Ouml: "Ö",
      times: "×",
      Oslash: "Ø",
      Ugrave: "Ù",
      Uacute: "Ú",
      Ucirc: "Û",
      Uuml: "Ü",
      Yacute: "Ý",
      THORN: "Þ",
      szlig: "ß",
      agrave: "à",
      aacute: "á",
      acirc: "â",
      atilde: "ã",
      auml: "ä",
      aring: "å",
      aelig: "æ",
      ccedil: "ç",
      egrave: "è",
      eacute: "é",
      ecirc: "ê",
      euml: "ë",
      igrave: "ì",
      iacute: "í",
      icirc: "î",
      iuml: "ï",
      eth: "ð",
      ntilde: "ñ",
      ograve: "ò",
      oacute: "ó",
      ocirc: "ô",
      otilde: "õ",
      ouml: "ö",
      divide: "÷",
      oslash: "ø",
      ugrave: "ù",
      uacute: "ú",
      ucirc: "û",
      uuml: "ü",
      yacute: "ý",
      thorn: "þ",
      yuml: "ÿ",
      OElig: "Œ",
      oelig: "œ",
      Scaron: "Š",
      scaron: "š",
      Yuml: "Ÿ",
      fnof: "ƒ",
      circ: "ˆ",
      tilde: "˜",
      Alpha: "Α",
      Beta: "Β",
      Gamma: "Γ",
      Delta: "Δ",
      Epsilon: "Ε",
      Zeta: "Ζ",
      Eta: "Η",
      Theta: "Θ",
      Iota: "Ι",
      Kappa: "Κ",
      Lambda: "Λ",
      Mu: "Μ",
      Nu: "Ν",
      Xi: "Ξ",
      Omicron: "Ο",
      Pi: "Π",
      Rho: "Ρ",
      Sigma: "Σ",
      Tau: "Τ",
      Upsilon: "Υ",
      Phi: "Φ",
      Chi: "Χ",
      Psi: "Ψ",
      Omega: "Ω",
      alpha: "α",
      beta: "β",
      gamma: "γ",
      delta: "δ",
      epsilon: "ε",
      zeta: "ζ",
      eta: "η",
      theta: "θ",
      iota: "ι",
      kappa: "κ",
      lambda: "λ",
      mu: "μ",
      nu: "ν",
      xi: "ξ",
      omicron: "ο",
      pi: "π",
      rho: "ρ",
      sigmaf: "ς",
      sigma: "σ",
      tau: "τ",
      upsilon: "υ",
      phi: "φ",
      chi: "χ",
      psi: "ψ",
      omega: "ω",
      thetasym: "ϑ",
      upsih: "ϒ",
      piv: "ϖ",
      ensp: " ",
      emsp: " ",
      thinsp: " ",
      zwnj: "‌",
      zwj: "‍",
      lrm: "‎",
      rlm: "‏",
      ndash: "–",
      mdash: "—",
      lsquo: "‘",
      rsquo: "’",
      sbquo: "‚",
      ldquo: "“",
      rdquo: "”",
      bdquo: "„",
      dagger: "†",
      Dagger: "‡",
      bull: "•",
      hellip: "…",
      permil: "‰",
      prime: "′",
      Prime: "″",
      lsaquo: "‹",
      rsaquo: "›",
      oline: "‾",
      frasl: "⁄",
      euro: "€",
      image: "ℑ",
      weierp: "℘",
      real: "ℜ",
      trade: "™",
      alefsym: "ℵ",
      larr: "←",
      uarr: "↑",
      rarr: "→",
      darr: "↓",
      harr: "↔",
      crarr: "↵",
      lArr: "⇐",
      uArr: "⇑",
      rArr: "⇒",
      dArr: "⇓",
      hArr: "⇔",
      forall: "∀",
      part: "∂",
      exist: "∃",
      empty: "∅",
      nabla: "∇",
      isin: "∈",
      notin: "∉",
      ni: "∋",
      prod: "∏",
      sum: "∑",
      minus: "−",
      lowast: "∗",
      radic: "√",
      prop: "∝",
      infin: "∞",
      ang: "∠",
      and: "∧",
      or: "∨",
      cap: "∩",
      cup: "∪",
      int: "∫",
      there4: "∴",
      sim: "∼",
      cong: "≅",
      asymp: "≈",
      ne: "≠",
      equiv: "≡",
      le: "≤",
      ge: "≥",
      sub: "⊂",
      sup: "⊃",
      nsub: "⊄",
      sube: "⊆",
      supe: "⊇",
      oplus: "⊕",
      otimes: "⊗",
      perp: "⊥",
      sdot: "⋅",
      lceil: "⌈",
      rceil: "⌉",
      lfloor: "⌊",
      rfloor: "⌋",
      lang: "〈",
      rang: "〉",
      loz: "◊",
      spades: "♠",
      clubs: "♣",
      hearts: "♥",
      diams: "♦"
    };
    var lineBreak = /\r\n|[\r\n\u2028\u2029]/;
    var lineBreakG = new RegExp(lineBreak.source, "g");
    function isNewLine(code2) {
      switch (code2) {
        case 10:
        case 13:
        case 8232:
        case 8233:
          return true;
        default:
          return false;
      }
    }
    function hasNewLine(input, start2, end) {
      for (let i = start2; i < end; i++) {
        if (isNewLine(input.charCodeAt(i))) {
          return true;
        }
      }
      return false;
    }
    var skipWhiteSpace = /(?:\s|\/\/.*|\/\*[^]*?\*\/)*/g;
    var skipWhiteSpaceInLine = /(?:[^\S\n\r\u2028\u2029]|\/\/.*|\/\*.*?\*\/)*/g;
    function isWhitespace(code2) {
      switch (code2) {
        case 9:
        case 11:
        case 12:
        case 32:
        case 160:
        case 5760:
        case 8192:
        case 8193:
        case 8194:
        case 8195:
        case 8196:
        case 8197:
        case 8198:
        case 8199:
        case 8200:
        case 8201:
        case 8202:
        case 8239:
        case 8287:
        case 12288:
        case 65279:
          return true;
        default:
          return false;
      }
    }
    var JsxErrors = ParseErrorEnum`jsx`({
      AttributeIsEmpty: "JSX attributes must only be assigned a non-empty expression.",
      MissingClosingTagElement: ({
        openingTagName
      }) => `Expected corresponding JSX closing tag for <${openingTagName}>.`,
      MissingClosingTagFragment: "Expected corresponding JSX closing tag for <>.",
      UnexpectedSequenceExpression: "Sequence expressions cannot be directly nested inside JSX. Did you mean to wrap it in parentheses (...)?",
      UnexpectedToken: ({
        unexpected: unexpected2,
        HTMLEntity
      }) => `Unexpected token \`${unexpected2}\`. Did you mean \`${HTMLEntity}\` or \`{'${unexpected2}'}\`?`,
      UnsupportedJsxValue: "JSX value should be either an expression or a quoted JSX text.",
      UnterminatedJsxContent: "Unterminated JSX contents.",
      UnwrappedAdjacentJSXElements: "Adjacent JSX elements must be wrapped in an enclosing tag. Did you want a JSX fragment <>...</>?"
    });
    function isFragment(object) {
      return object ? object.type === "JSXOpeningFragment" || object.type === "JSXClosingFragment" : false;
    }
    function getQualifiedJSXName(object) {
      if (object.type === "JSXIdentifier") {
        return object.name;
      }
      if (object.type === "JSXNamespacedName") {
        return object.namespace.name + ":" + object.name.name;
      }
      if (object.type === "JSXMemberExpression") {
        return getQualifiedJSXName(object.object) + "." + getQualifiedJSXName(object.property);
      }
      throw new Error("Node had unexpected type: " + object.type);
    }
    var jsx = (superClass) => class JSXParserMixin extends superClass {
      jsxReadToken() {
        let out = "";
        let chunkStart = this.state.pos;
        for (; ; ) {
          if (this.state.pos >= this.length) {
            throw this.raise(JsxErrors.UnterminatedJsxContent, this.state.startLoc);
          }
          const ch = this.input.charCodeAt(this.state.pos);
          switch (ch) {
            case 60:
            case 123:
              if (this.state.pos === this.state.start) {
                if (ch === 60 && this.state.canStartJSXElement) {
                  ++this.state.pos;
                  this.finishToken(143);
                } else {
                  super.getTokenFromCode(ch);
                }
                return;
              }
              out += this.input.slice(chunkStart, this.state.pos);
              this.finishToken(142, out);
              return;
            case 38:
              out += this.input.slice(chunkStart, this.state.pos);
              out += this.jsxReadEntity();
              chunkStart = this.state.pos;
              break;
            case 62:
            case 125:
            default:
              if (isNewLine(ch)) {
                out += this.input.slice(chunkStart, this.state.pos);
                out += this.jsxReadNewLine(true);
                chunkStart = this.state.pos;
              } else {
                ++this.state.pos;
              }
          }
        }
      }
      jsxReadNewLine(normalizeCRLF) {
        const ch = this.input.charCodeAt(this.state.pos);
        let out;
        ++this.state.pos;
        if (ch === 13 && this.input.charCodeAt(this.state.pos) === 10) {
          ++this.state.pos;
          out = normalizeCRLF ? "\n" : "\r\n";
        } else {
          out = String.fromCharCode(ch);
        }
        ++this.state.curLine;
        this.state.lineStart = this.state.pos;
        return out;
      }
      jsxReadString(quote2) {
        let out = "";
        let chunkStart = ++this.state.pos;
        for (; ; ) {
          if (this.state.pos >= this.length) {
            throw this.raise(Errors.UnterminatedString, this.state.startLoc);
          }
          const ch = this.input.charCodeAt(this.state.pos);
          if (ch === quote2) break;
          if (ch === 38) {
            out += this.input.slice(chunkStart, this.state.pos);
            out += this.jsxReadEntity();
            chunkStart = this.state.pos;
          } else if (isNewLine(ch)) {
            out += this.input.slice(chunkStart, this.state.pos);
            out += this.jsxReadNewLine(false);
            chunkStart = this.state.pos;
          } else {
            ++this.state.pos;
          }
        }
        out += this.input.slice(chunkStart, this.state.pos++);
        this.finishToken(134, out);
      }
      jsxReadEntity() {
        const startPos = ++this.state.pos;
        if (this.codePointAtPos(this.state.pos) === 35) {
          ++this.state.pos;
          let radix = 10;
          if (this.codePointAtPos(this.state.pos) === 120) {
            radix = 16;
            ++this.state.pos;
          }
          const codePoint = this.readInt(radix, void 0, false, "bail");
          if (codePoint !== null && this.codePointAtPos(this.state.pos) === 59) {
            ++this.state.pos;
            return String.fromCodePoint(codePoint);
          }
        } else {
          let count = 0;
          let semi = false;
          while (count++ < 10 && this.state.pos < this.length && !(semi = this.codePointAtPos(this.state.pos) === 59)) {
            ++this.state.pos;
          }
          if (semi) {
            const desc = this.input.slice(startPos, this.state.pos);
            const entity = entities[desc];
            ++this.state.pos;
            if (entity) {
              return entity;
            }
          }
        }
        this.state.pos = startPos;
        return "&";
      }
      jsxReadWord() {
        let ch;
        const start2 = this.state.pos;
        do {
          ch = this.input.charCodeAt(++this.state.pos);
        } while (isIdentifierChar(ch) || ch === 45);
        this.finishToken(141, this.input.slice(start2, this.state.pos));
      }
      jsxParseIdentifier() {
        const node = this.startNode();
        if (this.match(141)) {
          node.name = this.state.value;
        } else if (tokenIsKeyword(this.state.type)) {
          node.name = tokenLabelName(this.state.type);
        } else {
          this.unexpected();
        }
        this.next();
        return this.finishNode(node, "JSXIdentifier");
      }
      jsxParseNamespacedName() {
        const startLoc = this.state.startLoc;
        const name = this.jsxParseIdentifier();
        if (!this.eat(14)) return name;
        const node = this.startNodeAt(startLoc);
        node.namespace = name;
        node.name = this.jsxParseIdentifier();
        return this.finishNode(node, "JSXNamespacedName");
      }
      jsxParseElementName() {
        const startLoc = this.state.startLoc;
        let node = this.jsxParseNamespacedName();
        if (node.type === "JSXNamespacedName") {
          return node;
        }
        while (this.eat(16)) {
          const newNode = this.startNodeAt(startLoc);
          newNode.object = node;
          newNode.property = this.jsxParseIdentifier();
          node = this.finishNode(newNode, "JSXMemberExpression");
        }
        return node;
      }
      jsxParseAttributeValue() {
        let node;
        switch (this.state.type) {
          case 5:
            node = this.startNode();
            this.setContext(types.brace);
            this.next();
            node = this.jsxParseExpressionContainer(node, types.j_oTag);
            if (node.expression.type === "JSXEmptyExpression") {
              this.raise(JsxErrors.AttributeIsEmpty, node);
            }
            return node;
          case 143:
          case 134:
            return this.parseExprAtom();
          default:
            throw this.raise(JsxErrors.UnsupportedJsxValue, this.state.startLoc);
        }
      }
      jsxParseEmptyExpression() {
        const node = this.startNodeAt(this.state.lastTokEndLoc);
        return this.finishNodeAt(node, "JSXEmptyExpression", this.state.startLoc);
      }
      jsxParseSpreadChild(node) {
        this.next();
        node.expression = this.parseExpression();
        this.setContext(types.j_expr);
        this.state.canStartJSXElement = true;
        this.expect(8);
        return this.finishNode(node, "JSXSpreadChild");
      }
      jsxParseExpressionContainer(node, previousContext) {
        if (this.match(8)) {
          node.expression = this.jsxParseEmptyExpression();
        } else {
          const expression = this.parseExpression();
          node.expression = expression;
        }
        this.setContext(previousContext);
        this.state.canStartJSXElement = true;
        this.expect(8);
        return this.finishNode(node, "JSXExpressionContainer");
      }
      jsxParseAttribute() {
        const node = this.startNode();
        if (this.match(5)) {
          this.setContext(types.brace);
          this.next();
          this.expect(21);
          node.argument = this.parseMaybeAssignAllowIn();
          this.setContext(types.j_oTag);
          this.state.canStartJSXElement = true;
          this.expect(8);
          return this.finishNode(node, "JSXSpreadAttribute");
        }
        node.name = this.jsxParseNamespacedName();
        node.value = this.eat(29) ? this.jsxParseAttributeValue() : null;
        return this.finishNode(node, "JSXAttribute");
      }
      jsxParseOpeningElementAt(startLoc) {
        const node = this.startNodeAt(startLoc);
        if (this.eat(144)) {
          return this.finishNode(node, "JSXOpeningFragment");
        }
        node.name = this.jsxParseElementName();
        return this.jsxParseOpeningElementAfterName(node);
      }
      jsxParseOpeningElementAfterName(node) {
        const attributes = [];
        while (!this.match(56) && !this.match(144)) {
          attributes.push(this.jsxParseAttribute());
        }
        node.attributes = attributes;
        node.selfClosing = this.eat(56);
        this.expect(144);
        return this.finishNode(node, "JSXOpeningElement");
      }
      jsxParseClosingElementAt(startLoc) {
        const node = this.startNodeAt(startLoc);
        if (this.eat(144)) {
          return this.finishNode(node, "JSXClosingFragment");
        }
        node.name = this.jsxParseElementName();
        this.expect(144);
        return this.finishNode(node, "JSXClosingElement");
      }
      jsxParseElementAt(startLoc) {
        const node = this.startNodeAt(startLoc);
        const children = [];
        const openingElement = this.jsxParseOpeningElementAt(startLoc);
        let closingElement = null;
        if (!openingElement.selfClosing) {
          contents: for (; ; ) {
            switch (this.state.type) {
              case 143:
                startLoc = this.state.startLoc;
                this.next();
                if (this.eat(56)) {
                  closingElement = this.jsxParseClosingElementAt(startLoc);
                  break contents;
                }
                children.push(this.jsxParseElementAt(startLoc));
                break;
              case 142:
                children.push(this.parseLiteral(this.state.value, "JSXText"));
                break;
              case 5: {
                const node2 = this.startNode();
                this.setContext(types.brace);
                this.next();
                if (this.match(21)) {
                  children.push(this.jsxParseSpreadChild(node2));
                } else {
                  children.push(this.jsxParseExpressionContainer(node2, types.j_expr));
                }
                break;
              }
              default:
                this.unexpected();
            }
          }
          if (isFragment(openingElement) && !isFragment(closingElement) && closingElement !== null) {
            this.raise(JsxErrors.MissingClosingTagFragment, closingElement);
          } else if (!isFragment(openingElement) && isFragment(closingElement)) {
            this.raise(JsxErrors.MissingClosingTagElement, closingElement, {
              openingTagName: getQualifiedJSXName(openingElement.name)
            });
          } else if (!isFragment(openingElement) && !isFragment(closingElement)) {
            if (getQualifiedJSXName(closingElement.name) !== getQualifiedJSXName(openingElement.name)) {
              this.raise(JsxErrors.MissingClosingTagElement, closingElement, {
                openingTagName: getQualifiedJSXName(openingElement.name)
              });
            }
          }
        }
        if (isFragment(openingElement)) {
          node.openingFragment = openingElement;
          node.closingFragment = closingElement;
        } else {
          node.openingElement = openingElement;
          node.closingElement = closingElement;
        }
        node.children = children;
        if (this.match(47)) {
          throw this.raise(JsxErrors.UnwrappedAdjacentJSXElements, this.state.startLoc);
        }
        return isFragment(openingElement) ? this.finishNode(node, "JSXFragment") : this.finishNode(node, "JSXElement");
      }
      jsxParseElement() {
        const startLoc = this.state.startLoc;
        this.next();
        return this.jsxParseElementAt(startLoc);
      }
      setContext(newContext) {
        const {
          context
        } = this.state;
        context[context.length - 1] = newContext;
      }
      parseExprAtom(refExpressionErrors) {
        if (this.match(143)) {
          return this.jsxParseElement();
        } else if (this.match(47) && this.input.charCodeAt(this.state.pos) !== 33) {
          this.replaceToken(143);
          return this.jsxParseElement();
        } else {
          return super.parseExprAtom(refExpressionErrors);
        }
      }
      skipSpace() {
        const curContext = this.curContext();
        if (!curContext.preserveSpace) super.skipSpace();
      }
      getTokenFromCode(code2) {
        const context = this.curContext();
        if (context === types.j_expr) {
          this.jsxReadToken();
          return;
        }
        if (context === types.j_oTag || context === types.j_cTag) {
          if (isIdentifierStart(code2)) {
            this.jsxReadWord();
            return;
          }
          if (code2 === 62) {
            ++this.state.pos;
            this.finishToken(144);
            return;
          }
          if ((code2 === 34 || code2 === 39) && context === types.j_oTag) {
            this.jsxReadString(code2);
            return;
          }
        }
        if (code2 === 60 && this.state.canStartJSXElement && this.input.charCodeAt(this.state.pos + 1) !== 33) {
          ++this.state.pos;
          this.finishToken(143);
          return;
        }
        super.getTokenFromCode(code2);
      }
      updateContext(prevType) {
        const {
          context,
          type
        } = this.state;
        if (type === 56 && prevType === 143) {
          context.splice(-2, 2, types.j_cTag);
          this.state.canStartJSXElement = false;
        } else if (type === 143) {
          context.push(types.j_oTag);
        } else if (type === 144) {
          const out = context[context.length - 1];
          if (out === types.j_oTag && prevType === 56 || out === types.j_cTag) {
            context.pop();
            this.state.canStartJSXElement = context[context.length - 1] === types.j_expr;
          } else {
            this.setContext(types.j_expr);
            this.state.canStartJSXElement = true;
          }
        } else {
          this.state.canStartJSXElement = tokenComesBeforeExpression(type);
        }
      }
    };
    var TypeScriptScope = class extends Scope {
      constructor(...args) {
        super(...args);
        this.tsNames = /* @__PURE__ */ new Map();
      }
    };
    var TypeScriptScopeHandler = class extends ScopeHandler {
      constructor(...args) {
        super(...args);
        this.importsStack = [];
      }
      createScope(flags) {
        this.importsStack.push(/* @__PURE__ */ new Set());
        return new TypeScriptScope(flags);
      }
      enter(flags) {
        if (flags === 1024) {
          this.importsStack.push(/* @__PURE__ */ new Set());
        }
        super.enter(flags);
      }
      exit() {
        const flags = super.exit();
        if (flags === 1024) {
          this.importsStack.pop();
        }
        return flags;
      }
      hasImport(name, allowShadow) {
        const len = this.importsStack.length;
        if (this.importsStack[len - 1].has(name)) {
          return true;
        }
        if (!allowShadow && len > 1) {
          for (let i = 0; i < len - 1; i++) {
            if (this.importsStack[i].has(name)) return true;
          }
        }
        return false;
      }
      declareName(name, bindingType, loc) {
        if (bindingType & 4096) {
          if (this.hasImport(name, true)) {
            this.parser.raise(Errors.VarRedeclaration, loc, {
              identifierName: name
            });
          }
          this.importsStack[this.importsStack.length - 1].add(name);
          return;
        }
        const scope = this.currentScope();
        let type = scope.tsNames.get(name) || 0;
        if (bindingType & 1024) {
          this.maybeExportDefined(scope, name);
          scope.tsNames.set(name, type | 16);
          return;
        }
        super.declareName(name, bindingType, loc);
        if (bindingType & 2) {
          if (!(bindingType & 1)) {
            this.checkRedeclarationInScope(scope, name, bindingType, loc);
            this.maybeExportDefined(scope, name);
          }
          type = type | 1;
        }
        if (bindingType & 256) {
          type = type | 2;
        }
        if (bindingType & 512) {
          type = type | 4;
        }
        if (bindingType & 128) {
          type = type | 8;
        }
        if (type) scope.tsNames.set(name, type);
      }
      isRedeclaredInScope(scope, name, bindingType) {
        const type = scope.tsNames.get(name);
        if ((type & 2) > 0) {
          if (bindingType & 256) {
            const isConst = !!(bindingType & 512);
            const wasConst = (type & 4) > 0;
            return isConst !== wasConst;
          }
          return true;
        }
        if (bindingType & 128 && (type & 8) > 0) {
          if (scope.names.get(name) & 2) {
            return !!(bindingType & 1);
          } else {
            return false;
          }
        }
        if (bindingType & 2 && (type & 1) > 0) {
          return true;
        }
        return super.isRedeclaredInScope(scope, name, bindingType);
      }
      checkLocalExport(id) {
        const {
          name
        } = id;
        if (this.hasImport(name)) return;
        const len = this.scopeStack.length;
        for (let i = len - 1; i >= 0; i--) {
          const scope = this.scopeStack[i];
          const type = scope.tsNames.get(name);
          if ((type & 1) > 0 || (type & 16) > 0) {
            return;
          }
        }
        super.checkLocalExport(id);
      }
    };
    var ProductionParameterHandler = class {
      constructor() {
        this.stacks = [];
      }
      enter(flags) {
        this.stacks.push(flags);
      }
      exit() {
        this.stacks.pop();
      }
      currentFlags() {
        return this.stacks[this.stacks.length - 1];
      }
      get hasAwait() {
        return (this.currentFlags() & 2) > 0;
      }
      get hasYield() {
        return (this.currentFlags() & 1) > 0;
      }
      get hasReturn() {
        return (this.currentFlags() & 4) > 0;
      }
      get hasIn() {
        return (this.currentFlags() & 8) > 0;
      }
    };
    function functionFlags(isAsync, isGenerator) {
      return (isAsync ? 2 : 0) | (isGenerator ? 1 : 0);
    }
    var BaseParser = class {
      constructor() {
        this.sawUnambiguousESM = false;
        this.ambiguousScriptDifferentAst = false;
      }
      sourceToOffsetPos(sourcePos) {
        return sourcePos + this.startIndex;
      }
      offsetToSourcePos(offsetPos) {
        return offsetPos - this.startIndex;
      }
      hasPlugin(pluginConfig) {
        if (typeof pluginConfig === "string") {
          return this.plugins.has(pluginConfig);
        } else {
          const [pluginName, pluginOptions] = pluginConfig;
          if (!this.hasPlugin(pluginName)) {
            return false;
          }
          const actualOptions = this.plugins.get(pluginName);
          for (const key of Object.keys(pluginOptions)) {
            if ((actualOptions == null ? void 0 : actualOptions[key]) !== pluginOptions[key]) {
              return false;
            }
          }
          return true;
        }
      }
      getPluginOption(plugin, name) {
        var _this$plugins$get;
        return (_this$plugins$get = this.plugins.get(plugin)) == null ? void 0 : _this$plugins$get[name];
      }
    };
    function setTrailingComments(node, comments) {
      if (node.trailingComments === void 0) {
        node.trailingComments = comments;
      } else {
        node.trailingComments.unshift(...comments);
      }
    }
    function setLeadingComments(node, comments) {
      if (node.leadingComments === void 0) {
        node.leadingComments = comments;
      } else {
        node.leadingComments.unshift(...comments);
      }
    }
    function setInnerComments(node, comments) {
      if (node.innerComments === void 0) {
        node.innerComments = comments;
      } else {
        node.innerComments.unshift(...comments);
      }
    }
    function adjustInnerComments(node, elements, commentWS) {
      let lastElement = null;
      let i = elements.length;
      while (lastElement === null && i > 0) {
        lastElement = elements[--i];
      }
      if (lastElement === null || lastElement.start > commentWS.start) {
        setInnerComments(node, commentWS.comments);
      } else {
        setTrailingComments(lastElement, commentWS.comments);
      }
    }
    var CommentsParser = class extends BaseParser {
      addComment(comment) {
        if (this.filename) comment.loc.filename = this.filename;
        const {
          commentsLen
        } = this.state;
        if (this.comments.length !== commentsLen) {
          this.comments.length = commentsLen;
        }
        this.comments.push(comment);
        this.state.commentsLen++;
      }
      processComment(node) {
        const {
          commentStack
        } = this.state;
        const commentStackLength = commentStack.length;
        if (commentStackLength === 0) return;
        let i = commentStackLength - 1;
        const lastCommentWS = commentStack[i];
        if (lastCommentWS.start === node.end) {
          lastCommentWS.leadingNode = node;
          i--;
        }
        const {
          start: nodeStart
        } = node;
        for (; i >= 0; i--) {
          const commentWS = commentStack[i];
          const commentEnd = commentWS.end;
          if (commentEnd > nodeStart) {
            commentWS.containingNode = node;
            this.finalizeComment(commentWS);
            commentStack.splice(i, 1);
          } else {
            if (commentEnd === nodeStart) {
              commentWS.trailingNode = node;
            }
            break;
          }
        }
      }
      finalizeComment(commentWS) {
        var _node$options;
        const {
          comments
        } = commentWS;
        if (commentWS.leadingNode !== null || commentWS.trailingNode !== null) {
          if (commentWS.leadingNode !== null) {
            setTrailingComments(commentWS.leadingNode, comments);
          }
          if (commentWS.trailingNode !== null) {
            setLeadingComments(commentWS.trailingNode, comments);
          }
        } else {
          const node = commentWS.containingNode;
          const commentStart = commentWS.start;
          if (this.input.charCodeAt(this.offsetToSourcePos(commentStart) - 1) === 44) {
            switch (node.type) {
              case "ObjectExpression":
              case "ObjectPattern":
                adjustInnerComments(node, node.properties, commentWS);
                break;
              case "CallExpression":
              case "NewExpression":
              case "OptionalCallExpression":
                adjustInnerComments(node, node.arguments, commentWS);
                break;
              case "ImportExpression":
                adjustInnerComments(node, [node.source, (_node$options = node.options) != null ? _node$options : null], commentWS);
                break;
              case "FunctionDeclaration":
              case "FunctionExpression":
              case "ArrowFunctionExpression":
              case "ObjectMethod":
              case "ClassMethod":
              case "ClassPrivateMethod":
              case "TSTypeParameterDeclaration":
                adjustInnerComments(node, node.params, commentWS);
                break;
              case "ArrayExpression":
              case "ArrayPattern":
                adjustInnerComments(node, node.elements, commentWS);
                break;
              case "ExportNamedDeclaration":
              case "ImportDeclaration":
                adjustInnerComments(node, node.specifiers, commentWS);
                break;
              case "TSEnumDeclaration":
                adjustInnerComments(node, node.members, commentWS);
                break;
              case "TSEnumBody":
                adjustInnerComments(node, node.members, commentWS);
                break;
              case "TSInterfaceBody":
                adjustInnerComments(node, node.body, commentWS);
                break;
              default: {
                if (node.type === "RecordExpression") {
                  adjustInnerComments(node, node.properties, commentWS);
                  break;
                }
                if (node.type === "TupleExpression") {
                  adjustInnerComments(node, node.elements, commentWS);
                  break;
                }
                setInnerComments(node, comments);
              }
            }
          } else {
            setInnerComments(node, comments);
          }
        }
      }
      finalizeRemainingComments() {
        const {
          commentStack
        } = this.state;
        for (let i = commentStack.length - 1; i >= 0; i--) {
          this.finalizeComment(commentStack[i]);
        }
        this.state.commentStack = [];
      }
      resetPreviousNodeTrailingComments(node) {
        const {
          commentStack
        } = this.state;
        const {
          length
        } = commentStack;
        if (length === 0) return;
        const commentWS = commentStack[length - 1];
        if (commentWS.leadingNode === node) {
          commentWS.leadingNode = null;
        }
      }
      takeSurroundingComments(node, start2, end) {
        const {
          commentStack
        } = this.state;
        const commentStackLength = commentStack.length;
        if (commentStackLength === 0) return;
        let i = commentStackLength - 1;
        for (; i >= 0; i--) {
          const commentWS = commentStack[i];
          const commentEnd = commentWS.end;
          const commentStart = commentWS.start;
          if (commentStart === end) {
            commentWS.leadingNode = node;
          } else if (commentEnd === start2) {
            commentWS.trailingNode = node;
          } else if (commentEnd < start2) {
            break;
          }
        }
      }
    };
    var State = class _State {
      constructor() {
        this.flags = 1024;
        this.startIndex = void 0;
        this.curLine = void 0;
        this.lineStart = void 0;
        this.startLoc = void 0;
        this.endLoc = void 0;
        this.errors = [];
        this.potentialArrowAt = -1;
        this.noArrowAt = [];
        this.noArrowParamsConversionAt = [];
        this.topicContext = {
          maxNumOfResolvableTopics: 0,
          maxTopicIndex: null
        };
        this.labels = [];
        this.commentsLen = 0;
        this.commentStack = [];
        this.pos = 0;
        this.type = 140;
        this.value = null;
        this.start = 0;
        this.end = 0;
        this.lastTokEndLoc = null;
        this.lastTokStartLoc = null;
        this.context = [types.brace];
        this.firstInvalidTemplateEscapePos = null;
        this.strictErrors = /* @__PURE__ */ new Map();
        this.tokensLength = 0;
      }
      get strict() {
        return (this.flags & 1) > 0;
      }
      set strict(v) {
        if (v) this.flags |= 1;
        else this.flags &= -2;
      }
      init({
        strictMode,
        sourceType,
        startIndex,
        startLine,
        startColumn
      }) {
        this.strict = strictMode === false ? false : strictMode === true ? true : sourceType === "module";
        this.startIndex = startIndex;
        this.curLine = startLine;
        this.lineStart = -startColumn;
        this.startLoc = this.endLoc = new Position(startLine, startColumn, startIndex);
      }
      get maybeInArrowParameters() {
        return (this.flags & 2) > 0;
      }
      set maybeInArrowParameters(v) {
        if (v) this.flags |= 2;
        else this.flags &= -3;
      }
      get inType() {
        return (this.flags & 4) > 0;
      }
      set inType(v) {
        if (v) this.flags |= 4;
        else this.flags &= -5;
      }
      get noAnonFunctionType() {
        return (this.flags & 8) > 0;
      }
      set noAnonFunctionType(v) {
        if (v) this.flags |= 8;
        else this.flags &= -9;
      }
      get hasFlowComment() {
        return (this.flags & 16) > 0;
      }
      set hasFlowComment(v) {
        if (v) this.flags |= 16;
        else this.flags &= -17;
      }
      get isAmbientContext() {
        return (this.flags & 32) > 0;
      }
      set isAmbientContext(v) {
        if (v) this.flags |= 32;
        else this.flags &= -33;
      }
      get inAbstractClass() {
        return (this.flags & 64) > 0;
      }
      set inAbstractClass(v) {
        if (v) this.flags |= 64;
        else this.flags &= -65;
      }
      get inDisallowConditionalTypesContext() {
        return (this.flags & 128) > 0;
      }
      set inDisallowConditionalTypesContext(v) {
        if (v) this.flags |= 128;
        else this.flags &= -129;
      }
      get soloAwait() {
        return (this.flags & 256) > 0;
      }
      set soloAwait(v) {
        if (v) this.flags |= 256;
        else this.flags &= -257;
      }
      get inFSharpPipelineDirectBody() {
        return (this.flags & 512) > 0;
      }
      set inFSharpPipelineDirectBody(v) {
        if (v) this.flags |= 512;
        else this.flags &= -513;
      }
      get canStartJSXElement() {
        return (this.flags & 1024) > 0;
      }
      set canStartJSXElement(v) {
        if (v) this.flags |= 1024;
        else this.flags &= -1025;
      }
      get containsEsc() {
        return (this.flags & 2048) > 0;
      }
      set containsEsc(v) {
        if (v) this.flags |= 2048;
        else this.flags &= -2049;
      }
      get hasTopLevelAwait() {
        return (this.flags & 4096) > 0;
      }
      set hasTopLevelAwait(v) {
        if (v) this.flags |= 4096;
        else this.flags &= -4097;
      }
      curPosition() {
        return new Position(this.curLine, this.pos - this.lineStart, this.pos + this.startIndex);
      }
      clone() {
        const state = new _State();
        state.flags = this.flags;
        state.startIndex = this.startIndex;
        state.curLine = this.curLine;
        state.lineStart = this.lineStart;
        state.startLoc = this.startLoc;
        state.endLoc = this.endLoc;
        state.errors = this.errors.slice();
        state.potentialArrowAt = this.potentialArrowAt;
        state.noArrowAt = this.noArrowAt.slice();
        state.noArrowParamsConversionAt = this.noArrowParamsConversionAt.slice();
        state.topicContext = this.topicContext;
        state.labels = this.labels.slice();
        state.commentsLen = this.commentsLen;
        state.commentStack = this.commentStack.slice();
        state.pos = this.pos;
        state.type = this.type;
        state.value = this.value;
        state.start = this.start;
        state.end = this.end;
        state.lastTokEndLoc = this.lastTokEndLoc;
        state.lastTokStartLoc = this.lastTokStartLoc;
        state.context = this.context.slice();
        state.firstInvalidTemplateEscapePos = this.firstInvalidTemplateEscapePos;
        state.strictErrors = this.strictErrors;
        state.tokensLength = this.tokensLength;
        return state;
      }
    };
    var _isDigit = function isDigit(code2) {
      return code2 >= 48 && code2 <= 57;
    };
    var forbiddenNumericSeparatorSiblings = {
      decBinOct: /* @__PURE__ */ new Set([46, 66, 69, 79, 95, 98, 101, 111]),
      hex: /* @__PURE__ */ new Set([46, 88, 95, 120])
    };
    var isAllowedNumericSeparatorSibling = {
      bin: (ch) => ch === 48 || ch === 49,
      oct: (ch) => ch >= 48 && ch <= 55,
      dec: (ch) => ch >= 48 && ch <= 57,
      hex: (ch) => ch >= 48 && ch <= 57 || ch >= 65 && ch <= 70 || ch >= 97 && ch <= 102
    };
    function readStringContents(type, input, pos, lineStart4, curLine, errors) {
      const initialPos = pos;
      const initialLineStart = lineStart4;
      const initialCurLine = curLine;
      let out = "";
      let firstInvalidLoc = null;
      let chunkStart = pos;
      const {
        length
      } = input;
      for (; ; ) {
        if (pos >= length) {
          errors.unterminated(initialPos, initialLineStart, initialCurLine);
          out += input.slice(chunkStart, pos);
          break;
        }
        const ch = input.charCodeAt(pos);
        if (isStringEnd(type, ch, input, pos)) {
          out += input.slice(chunkStart, pos);
          break;
        }
        if (ch === 92) {
          out += input.slice(chunkStart, pos);
          const res = readEscapedChar(input, pos, lineStart4, curLine, type === "template", errors);
          if (res.ch === null && !firstInvalidLoc) {
            firstInvalidLoc = {
              pos,
              lineStart: lineStart4,
              curLine
            };
          } else {
            out += res.ch;
          }
          ({
            pos,
            lineStart: lineStart4,
            curLine
          } = res);
          chunkStart = pos;
        } else if (ch === 8232 || ch === 8233) {
          ++pos;
          ++curLine;
          lineStart4 = pos;
        } else if (ch === 10 || ch === 13) {
          if (type === "template") {
            out += input.slice(chunkStart, pos) + "\n";
            ++pos;
            if (ch === 13 && input.charCodeAt(pos) === 10) {
              ++pos;
            }
            ++curLine;
            chunkStart = lineStart4 = pos;
          } else {
            errors.unterminated(initialPos, initialLineStart, initialCurLine);
          }
        } else {
          ++pos;
        }
      }
      return {
        pos,
        str: out,
        firstInvalidLoc,
        lineStart: lineStart4,
        curLine,
        containsInvalid: !!firstInvalidLoc
      };
    }
    function isStringEnd(type, ch, input, pos) {
      if (type === "template") {
        return ch === 96 || ch === 36 && input.charCodeAt(pos + 1) === 123;
      }
      return ch === (type === "double" ? 34 : 39);
    }
    function readEscapedChar(input, pos, lineStart4, curLine, inTemplate, errors) {
      const throwOnInvalid = !inTemplate;
      pos++;
      const res = (ch2) => ({
        pos,
        ch: ch2,
        lineStart: lineStart4,
        curLine
      });
      const ch = input.charCodeAt(pos++);
      switch (ch) {
        case 110:
          return res("\n");
        case 114:
          return res("\r");
        case 120: {
          let code2;
          ({
            code: code2,
            pos
          } = readHexChar(input, pos, lineStart4, curLine, 2, false, throwOnInvalid, errors));
          return res(code2 === null ? null : String.fromCharCode(code2));
        }
        case 117: {
          let code2;
          ({
            code: code2,
            pos
          } = readCodePoint(input, pos, lineStart4, curLine, throwOnInvalid, errors));
          return res(code2 === null ? null : String.fromCodePoint(code2));
        }
        case 116:
          return res("	");
        case 98:
          return res("\b");
        case 118:
          return res("\v");
        case 102:
          return res("\f");
        case 13:
          if (input.charCodeAt(pos) === 10) {
            ++pos;
          }
        case 10:
          lineStart4 = pos;
          ++curLine;
        case 8232:
        case 8233:
          return res("");
        case 56:
        case 57:
          if (inTemplate) {
            return res(null);
          } else {
            errors.strictNumericEscape(pos - 1, lineStart4, curLine);
          }
        default:
          if (ch >= 48 && ch <= 55) {
            const startPos = pos - 1;
            const match = /^[0-7]+/.exec(input.slice(startPos, pos + 2));
            let octalStr = match[0];
            let octal = parseInt(octalStr, 8);
            if (octal > 255) {
              octalStr = octalStr.slice(0, -1);
              octal = parseInt(octalStr, 8);
            }
            pos += octalStr.length - 1;
            const next = input.charCodeAt(pos);
            if (octalStr !== "0" || next === 56 || next === 57) {
              if (inTemplate) {
                return res(null);
              } else {
                errors.strictNumericEscape(startPos, lineStart4, curLine);
              }
            }
            return res(String.fromCharCode(octal));
          }
          return res(String.fromCharCode(ch));
      }
    }
    function readHexChar(input, pos, lineStart4, curLine, len, forceLen, throwOnInvalid, errors) {
      const initialPos = pos;
      let n;
      ({
        n,
        pos
      } = readInt(input, pos, lineStart4, curLine, 16, len, forceLen, false, errors, !throwOnInvalid));
      if (n === null) {
        if (throwOnInvalid) {
          errors.invalidEscapeSequence(initialPos, lineStart4, curLine);
        } else {
          pos = initialPos - 1;
        }
      }
      return {
        code: n,
        pos
      };
    }
    function readInt(input, pos, lineStart4, curLine, radix, len, forceLen, allowNumSeparator, errors, bailOnError) {
      const start2 = pos;
      const forbiddenSiblings = radix === 16 ? forbiddenNumericSeparatorSiblings.hex : forbiddenNumericSeparatorSiblings.decBinOct;
      const isAllowedSibling = radix === 16 ? isAllowedNumericSeparatorSibling.hex : radix === 10 ? isAllowedNumericSeparatorSibling.dec : radix === 8 ? isAllowedNumericSeparatorSibling.oct : isAllowedNumericSeparatorSibling.bin;
      let invalid = false;
      let total = 0;
      for (let i = 0, e = len == null ? Infinity : len; i < e; ++i) {
        const code2 = input.charCodeAt(pos);
        let val;
        if (code2 === 95 && allowNumSeparator !== "bail") {
          const prev = input.charCodeAt(pos - 1);
          const next = input.charCodeAt(pos + 1);
          if (!allowNumSeparator) {
            if (bailOnError) return {
              n: null,
              pos
            };
            errors.numericSeparatorInEscapeSequence(pos, lineStart4, curLine);
          } else if (Number.isNaN(next) || !isAllowedSibling(next) || forbiddenSiblings.has(prev) || forbiddenSiblings.has(next)) {
            if (bailOnError) return {
              n: null,
              pos
            };
            errors.unexpectedNumericSeparator(pos, lineStart4, curLine);
          }
          ++pos;
          continue;
        }
        if (code2 >= 97) {
          val = code2 - 97 + 10;
        } else if (code2 >= 65) {
          val = code2 - 65 + 10;
        } else if (_isDigit(code2)) {
          val = code2 - 48;
        } else {
          val = Infinity;
        }
        if (val >= radix) {
          if (val <= 9 && bailOnError) {
            return {
              n: null,
              pos
            };
          } else if (val <= 9 && errors.invalidDigit(pos, lineStart4, curLine, radix)) {
            val = 0;
          } else if (forceLen) {
            val = 0;
            invalid = true;
          } else {
            break;
          }
        }
        ++pos;
        total = total * radix + val;
      }
      if (pos === start2 || len != null && pos - start2 !== len || invalid) {
        return {
          n: null,
          pos
        };
      }
      return {
        n: total,
        pos
      };
    }
    function readCodePoint(input, pos, lineStart4, curLine, throwOnInvalid, errors) {
      const ch = input.charCodeAt(pos);
      let code2;
      if (ch === 123) {
        ++pos;
        ({
          code: code2,
          pos
        } = readHexChar(input, pos, lineStart4, curLine, input.indexOf("}", pos) - pos, true, throwOnInvalid, errors));
        ++pos;
        if (code2 !== null && code2 > 1114111) {
          if (throwOnInvalid) {
            errors.invalidCodePoint(pos, lineStart4, curLine);
          } else {
            return {
              code: null,
              pos
            };
          }
        }
      } else {
        ({
          code: code2,
          pos
        } = readHexChar(input, pos, lineStart4, curLine, 4, false, throwOnInvalid, errors));
      }
      return {
        code: code2,
        pos
      };
    }
    function buildPosition(pos, lineStart4, curLine) {
      return new Position(curLine, pos - lineStart4, pos);
    }
    var VALID_REGEX_FLAGS = /* @__PURE__ */ new Set([103, 109, 115, 105, 121, 117, 100, 118]);
    var Token = class {
      constructor(state) {
        const startIndex = state.startIndex || 0;
        this.type = state.type;
        this.value = state.value;
        this.start = startIndex + state.start;
        this.end = startIndex + state.end;
        this.loc = new SourceLocation(state.startLoc, state.endLoc);
      }
    };
    var Tokenizer = class extends CommentsParser {
      constructor(options, input) {
        super();
        this.isLookahead = void 0;
        this.tokens = [];
        this.errorHandlers_readInt = {
          invalidDigit: (pos, lineStart4, curLine, radix) => {
            if (!(this.optionFlags & 2048)) return false;
            this.raise(Errors.InvalidDigit, buildPosition(pos, lineStart4, curLine), {
              radix
            });
            return true;
          },
          numericSeparatorInEscapeSequence: this.errorBuilder(Errors.NumericSeparatorInEscapeSequence),
          unexpectedNumericSeparator: this.errorBuilder(Errors.UnexpectedNumericSeparator)
        };
        this.errorHandlers_readCodePoint = Object.assign({}, this.errorHandlers_readInt, {
          invalidEscapeSequence: this.errorBuilder(Errors.InvalidEscapeSequence),
          invalidCodePoint: this.errorBuilder(Errors.InvalidCodePoint)
        });
        this.errorHandlers_readStringContents_string = Object.assign({}, this.errorHandlers_readCodePoint, {
          strictNumericEscape: (pos, lineStart4, curLine) => {
            this.recordStrictModeErrors(Errors.StrictNumericEscape, buildPosition(pos, lineStart4, curLine));
          },
          unterminated: (pos, lineStart4, curLine) => {
            throw this.raise(Errors.UnterminatedString, buildPosition(pos - 1, lineStart4, curLine));
          }
        });
        this.errorHandlers_readStringContents_template = Object.assign({}, this.errorHandlers_readCodePoint, {
          strictNumericEscape: this.errorBuilder(Errors.StrictNumericEscape),
          unterminated: (pos, lineStart4, curLine) => {
            throw this.raise(Errors.UnterminatedTemplate, buildPosition(pos, lineStart4, curLine));
          }
        });
        this.state = new State();
        this.state.init(options);
        this.input = input;
        this.length = input.length;
        this.comments = [];
        this.isLookahead = false;
      }
      pushToken(token) {
        this.tokens.length = this.state.tokensLength;
        this.tokens.push(token);
        ++this.state.tokensLength;
      }
      next() {
        this.checkKeywordEscapes();
        if (this.optionFlags & 256) {
          this.pushToken(new Token(this.state));
        }
        this.state.lastTokEndLoc = this.state.endLoc;
        this.state.lastTokStartLoc = this.state.startLoc;
        this.nextToken();
      }
      eat(type) {
        if (this.match(type)) {
          this.next();
          return true;
        } else {
          return false;
        }
      }
      match(type) {
        return this.state.type === type;
      }
      createLookaheadState(state) {
        return {
          pos: state.pos,
          value: null,
          type: state.type,
          start: state.start,
          end: state.end,
          context: [this.curContext()],
          inType: state.inType,
          startLoc: state.startLoc,
          lastTokEndLoc: state.lastTokEndLoc,
          curLine: state.curLine,
          lineStart: state.lineStart,
          curPosition: state.curPosition
        };
      }
      lookahead() {
        const old = this.state;
        this.state = this.createLookaheadState(old);
        this.isLookahead = true;
        this.nextToken();
        this.isLookahead = false;
        const curr = this.state;
        this.state = old;
        return curr;
      }
      nextTokenStart() {
        return this.nextTokenStartSince(this.state.pos);
      }
      nextTokenStartSince(pos) {
        skipWhiteSpace.lastIndex = pos;
        return skipWhiteSpace.test(this.input) ? skipWhiteSpace.lastIndex : pos;
      }
      lookaheadCharCode() {
        return this.lookaheadCharCodeSince(this.state.pos);
      }
      lookaheadCharCodeSince(pos) {
        return this.input.charCodeAt(this.nextTokenStartSince(pos));
      }
      nextTokenInLineStart() {
        return this.nextTokenInLineStartSince(this.state.pos);
      }
      nextTokenInLineStartSince(pos) {
        skipWhiteSpaceInLine.lastIndex = pos;
        return skipWhiteSpaceInLine.test(this.input) ? skipWhiteSpaceInLine.lastIndex : pos;
      }
      lookaheadInLineCharCode() {
        return this.input.charCodeAt(this.nextTokenInLineStart());
      }
      codePointAtPos(pos) {
        let cp = this.input.charCodeAt(pos);
        if ((cp & 64512) === 55296 && ++pos < this.input.length) {
          const trail = this.input.charCodeAt(pos);
          if ((trail & 64512) === 56320) {
            cp = 65536 + ((cp & 1023) << 10) + (trail & 1023);
          }
        }
        return cp;
      }
      setStrict(strict) {
        this.state.strict = strict;
        if (strict) {
          this.state.strictErrors.forEach(([toParseError, at]) => this.raise(toParseError, at));
          this.state.strictErrors.clear();
        }
      }
      curContext() {
        return this.state.context[this.state.context.length - 1];
      }
      nextToken() {
        this.skipSpace();
        this.state.start = this.state.pos;
        if (!this.isLookahead) this.state.startLoc = this.state.curPosition();
        if (this.state.pos >= this.length) {
          this.finishToken(140);
          return;
        }
        this.getTokenFromCode(this.codePointAtPos(this.state.pos));
      }
      skipBlockComment(commentEnd) {
        let startLoc;
        if (!this.isLookahead) startLoc = this.state.curPosition();
        const start2 = this.state.pos;
        const end = this.input.indexOf(commentEnd, start2 + 2);
        if (end === -1) {
          throw this.raise(Errors.UnterminatedComment, this.state.curPosition());
        }
        this.state.pos = end + commentEnd.length;
        lineBreakG.lastIndex = start2 + 2;
        while (lineBreakG.test(this.input) && lineBreakG.lastIndex <= end) {
          ++this.state.curLine;
          this.state.lineStart = lineBreakG.lastIndex;
        }
        if (this.isLookahead) return;
        const comment = {
          type: "CommentBlock",
          value: this.input.slice(start2 + 2, end),
          start: this.sourceToOffsetPos(start2),
          end: this.sourceToOffsetPos(end + commentEnd.length),
          loc: new SourceLocation(startLoc, this.state.curPosition())
        };
        if (this.optionFlags & 256) this.pushToken(comment);
        return comment;
      }
      skipLineComment(startSkip) {
        const start2 = this.state.pos;
        let startLoc;
        if (!this.isLookahead) startLoc = this.state.curPosition();
        let ch = this.input.charCodeAt(this.state.pos += startSkip);
        if (this.state.pos < this.length) {
          while (!isNewLine(ch) && ++this.state.pos < this.length) {
            ch = this.input.charCodeAt(this.state.pos);
          }
        }
        if (this.isLookahead) return;
        const end = this.state.pos;
        const value = this.input.slice(start2 + startSkip, end);
        const comment = {
          type: "CommentLine",
          value,
          start: this.sourceToOffsetPos(start2),
          end: this.sourceToOffsetPos(end),
          loc: new SourceLocation(startLoc, this.state.curPosition())
        };
        if (this.optionFlags & 256) this.pushToken(comment);
        return comment;
      }
      skipSpace() {
        const spaceStart = this.state.pos;
        const comments = this.optionFlags & 4096 ? [] : null;
        loop: while (this.state.pos < this.length) {
          const ch = this.input.charCodeAt(this.state.pos);
          switch (ch) {
            case 32:
            case 160:
            case 9:
              ++this.state.pos;
              break;
            case 13:
              if (this.input.charCodeAt(this.state.pos + 1) === 10) {
                ++this.state.pos;
              }
            case 10:
            case 8232:
            case 8233:
              ++this.state.pos;
              ++this.state.curLine;
              this.state.lineStart = this.state.pos;
              break;
            case 47:
              switch (this.input.charCodeAt(this.state.pos + 1)) {
                case 42: {
                  const comment = this.skipBlockComment("*/");
                  if (comment !== void 0) {
                    this.addComment(comment);
                    comments == null || comments.push(comment);
                  }
                  break;
                }
                case 47: {
                  const comment = this.skipLineComment(2);
                  if (comment !== void 0) {
                    this.addComment(comment);
                    comments == null || comments.push(comment);
                  }
                  break;
                }
                default:
                  break loop;
              }
              break;
            default:
              if (isWhitespace(ch)) {
                ++this.state.pos;
              } else if (ch === 45 && !this.inModule && this.optionFlags & 8192) {
                const pos = this.state.pos;
                if (this.input.charCodeAt(pos + 1) === 45 && this.input.charCodeAt(pos + 2) === 62 && (spaceStart === 0 || this.state.lineStart > spaceStart)) {
                  const comment = this.skipLineComment(3);
                  if (comment !== void 0) {
                    this.addComment(comment);
                    comments == null || comments.push(comment);
                  }
                } else {
                  break loop;
                }
              } else if (ch === 60 && !this.inModule && this.optionFlags & 8192) {
                const pos = this.state.pos;
                if (this.input.charCodeAt(pos + 1) === 33 && this.input.charCodeAt(pos + 2) === 45 && this.input.charCodeAt(pos + 3) === 45) {
                  const comment = this.skipLineComment(4);
                  if (comment !== void 0) {
                    this.addComment(comment);
                    comments == null || comments.push(comment);
                  }
                } else {
                  break loop;
                }
              } else {
                break loop;
              }
          }
        }
        if ((comments == null ? void 0 : comments.length) > 0) {
          const end = this.state.pos;
          const commentWhitespace = {
            start: this.sourceToOffsetPos(spaceStart),
            end: this.sourceToOffsetPos(end),
            comments,
            leadingNode: null,
            trailingNode: null,
            containingNode: null
          };
          this.state.commentStack.push(commentWhitespace);
        }
      }
      finishToken(type, val) {
        this.state.end = this.state.pos;
        this.state.endLoc = this.state.curPosition();
        const prevType = this.state.type;
        this.state.type = type;
        this.state.value = val;
        if (!this.isLookahead) {
          this.updateContext(prevType);
        }
      }
      replaceToken(type) {
        this.state.type = type;
        this.updateContext();
      }
      readToken_numberSign() {
        if (this.state.pos === 0 && this.readToken_interpreter()) {
          return;
        }
        const nextPos = this.state.pos + 1;
        const next = this.codePointAtPos(nextPos);
        if (next >= 48 && next <= 57) {
          throw this.raise(Errors.UnexpectedDigitAfterHash, this.state.curPosition());
        }
        if (next === 123 || next === 91 && this.hasPlugin("recordAndTuple")) {
          this.expectPlugin("recordAndTuple");
          if (this.getPluginOption("recordAndTuple", "syntaxType") === "bar") {
            throw this.raise(next === 123 ? Errors.RecordExpressionHashIncorrectStartSyntaxType : Errors.TupleExpressionHashIncorrectStartSyntaxType, this.state.curPosition());
          }
          this.state.pos += 2;
          if (next === 123) {
            this.finishToken(7);
          } else {
            this.finishToken(1);
          }
        } else if (isIdentifierStart(next)) {
          ++this.state.pos;
          this.finishToken(139, this.readWord1(next));
        } else if (next === 92) {
          ++this.state.pos;
          this.finishToken(139, this.readWord1());
        } else {
          this.finishOp(27, 1);
        }
      }
      readToken_dot() {
        const next = this.input.charCodeAt(this.state.pos + 1);
        if (next >= 48 && next <= 57) {
          this.readNumber(true);
          return;
        }
        if (next === 46 && this.input.charCodeAt(this.state.pos + 2) === 46) {
          this.state.pos += 3;
          this.finishToken(21);
        } else {
          ++this.state.pos;
          this.finishToken(16);
        }
      }
      readToken_slash() {
        const next = this.input.charCodeAt(this.state.pos + 1);
        if (next === 61) {
          this.finishOp(31, 2);
        } else {
          this.finishOp(56, 1);
        }
      }
      readToken_interpreter() {
        if (this.state.pos !== 0 || this.length < 2) return false;
        let ch = this.input.charCodeAt(this.state.pos + 1);
        if (ch !== 33) return false;
        const start2 = this.state.pos;
        this.state.pos += 1;
        while (!isNewLine(ch) && ++this.state.pos < this.length) {
          ch = this.input.charCodeAt(this.state.pos);
        }
        const value = this.input.slice(start2 + 2, this.state.pos);
        this.finishToken(28, value);
        return true;
      }
      readToken_mult_modulo(code2) {
        let type = code2 === 42 ? 55 : 54;
        let width = 1;
        let next = this.input.charCodeAt(this.state.pos + 1);
        if (code2 === 42 && next === 42) {
          width++;
          next = this.input.charCodeAt(this.state.pos + 2);
          type = 57;
        }
        if (next === 61 && !this.state.inType) {
          width++;
          type = code2 === 37 ? 33 : 30;
        }
        this.finishOp(type, width);
      }
      readToken_pipe_amp(code2) {
        const next = this.input.charCodeAt(this.state.pos + 1);
        if (next === code2) {
          if (this.input.charCodeAt(this.state.pos + 2) === 61) {
            this.finishOp(30, 3);
          } else {
            this.finishOp(code2 === 124 ? 41 : 42, 2);
          }
          return;
        }
        if (code2 === 124) {
          if (next === 62) {
            this.finishOp(39, 2);
            return;
          }
          if (this.hasPlugin("recordAndTuple") && next === 125) {
            if (this.getPluginOption("recordAndTuple", "syntaxType") !== "bar") {
              throw this.raise(Errors.RecordExpressionBarIncorrectEndSyntaxType, this.state.curPosition());
            }
            this.state.pos += 2;
            this.finishToken(9);
            return;
          }
          if (this.hasPlugin("recordAndTuple") && next === 93) {
            if (this.getPluginOption("recordAndTuple", "syntaxType") !== "bar") {
              throw this.raise(Errors.TupleExpressionBarIncorrectEndSyntaxType, this.state.curPosition());
            }
            this.state.pos += 2;
            this.finishToken(4);
            return;
          }
        }
        if (next === 61) {
          this.finishOp(30, 2);
          return;
        }
        this.finishOp(code2 === 124 ? 43 : 45, 1);
      }
      readToken_caret() {
        const next = this.input.charCodeAt(this.state.pos + 1);
        if (next === 61 && !this.state.inType) {
          this.finishOp(32, 2);
        } else if (next === 94 && this.hasPlugin(["pipelineOperator", {
          proposal: "hack",
          topicToken: "^^"
        }])) {
          this.finishOp(37, 2);
          const lookaheadCh = this.input.codePointAt(this.state.pos);
          if (lookaheadCh === 94) {
            this.unexpected();
          }
        } else {
          this.finishOp(44, 1);
        }
      }
      readToken_atSign() {
        const next = this.input.charCodeAt(this.state.pos + 1);
        if (next === 64 && this.hasPlugin(["pipelineOperator", {
          proposal: "hack",
          topicToken: "@@"
        }])) {
          this.finishOp(38, 2);
        } else {
          this.finishOp(26, 1);
        }
      }
      readToken_plus_min(code2) {
        const next = this.input.charCodeAt(this.state.pos + 1);
        if (next === code2) {
          this.finishOp(34, 2);
          return;
        }
        if (next === 61) {
          this.finishOp(30, 2);
        } else {
          this.finishOp(53, 1);
        }
      }
      readToken_lt() {
        const {
          pos
        } = this.state;
        const next = this.input.charCodeAt(pos + 1);
        if (next === 60) {
          if (this.input.charCodeAt(pos + 2) === 61) {
            this.finishOp(30, 3);
            return;
          }
          this.finishOp(51, 2);
          return;
        }
        if (next === 61) {
          this.finishOp(49, 2);
          return;
        }
        this.finishOp(47, 1);
      }
      readToken_gt() {
        const {
          pos
        } = this.state;
        const next = this.input.charCodeAt(pos + 1);
        if (next === 62) {
          const size = this.input.charCodeAt(pos + 2) === 62 ? 3 : 2;
          if (this.input.charCodeAt(pos + size) === 61) {
            this.finishOp(30, size + 1);
            return;
          }
          this.finishOp(52, size);
          return;
        }
        if (next === 61) {
          this.finishOp(49, 2);
          return;
        }
        this.finishOp(48, 1);
      }
      readToken_eq_excl(code2) {
        const next = this.input.charCodeAt(this.state.pos + 1);
        if (next === 61) {
          this.finishOp(46, this.input.charCodeAt(this.state.pos + 2) === 61 ? 3 : 2);
          return;
        }
        if (code2 === 61 && next === 62) {
          this.state.pos += 2;
          this.finishToken(19);
          return;
        }
        this.finishOp(code2 === 61 ? 29 : 35, 1);
      }
      readToken_question() {
        const next = this.input.charCodeAt(this.state.pos + 1);
        const next2 = this.input.charCodeAt(this.state.pos + 2);
        if (next === 63) {
          if (next2 === 61) {
            this.finishOp(30, 3);
          } else {
            this.finishOp(40, 2);
          }
        } else if (next === 46 && !(next2 >= 48 && next2 <= 57)) {
          this.state.pos += 2;
          this.finishToken(18);
        } else {
          ++this.state.pos;
          this.finishToken(17);
        }
      }
      getTokenFromCode(code2) {
        switch (code2) {
          case 46:
            this.readToken_dot();
            return;
          case 40:
            ++this.state.pos;
            this.finishToken(10);
            return;
          case 41:
            ++this.state.pos;
            this.finishToken(11);
            return;
          case 59:
            ++this.state.pos;
            this.finishToken(13);
            return;
          case 44:
            ++this.state.pos;
            this.finishToken(12);
            return;
          case 91:
            if (this.hasPlugin("recordAndTuple") && this.input.charCodeAt(this.state.pos + 1) === 124) {
              if (this.getPluginOption("recordAndTuple", "syntaxType") !== "bar") {
                throw this.raise(Errors.TupleExpressionBarIncorrectStartSyntaxType, this.state.curPosition());
              }
              this.state.pos += 2;
              this.finishToken(2);
            } else {
              ++this.state.pos;
              this.finishToken(0);
            }
            return;
          case 93:
            ++this.state.pos;
            this.finishToken(3);
            return;
          case 123:
            if (this.hasPlugin("recordAndTuple") && this.input.charCodeAt(this.state.pos + 1) === 124) {
              if (this.getPluginOption("recordAndTuple", "syntaxType") !== "bar") {
                throw this.raise(Errors.RecordExpressionBarIncorrectStartSyntaxType, this.state.curPosition());
              }
              this.state.pos += 2;
              this.finishToken(6);
            } else {
              ++this.state.pos;
              this.finishToken(5);
            }
            return;
          case 125:
            ++this.state.pos;
            this.finishToken(8);
            return;
          case 58:
            if (this.hasPlugin("functionBind") && this.input.charCodeAt(this.state.pos + 1) === 58) {
              this.finishOp(15, 2);
            } else {
              ++this.state.pos;
              this.finishToken(14);
            }
            return;
          case 63:
            this.readToken_question();
            return;
          case 96:
            this.readTemplateToken();
            return;
          case 48: {
            const next = this.input.charCodeAt(this.state.pos + 1);
            if (next === 120 || next === 88) {
              this.readRadixNumber(16);
              return;
            }
            if (next === 111 || next === 79) {
              this.readRadixNumber(8);
              return;
            }
            if (next === 98 || next === 66) {
              this.readRadixNumber(2);
              return;
            }
          }
          case 49:
          case 50:
          case 51:
          case 52:
          case 53:
          case 54:
          case 55:
          case 56:
          case 57:
            this.readNumber(false);
            return;
          case 34:
          case 39:
            this.readString(code2);
            return;
          case 47:
            this.readToken_slash();
            return;
          case 37:
          case 42:
            this.readToken_mult_modulo(code2);
            return;
          case 124:
          case 38:
            this.readToken_pipe_amp(code2);
            return;
          case 94:
            this.readToken_caret();
            return;
          case 43:
          case 45:
            this.readToken_plus_min(code2);
            return;
          case 60:
            this.readToken_lt();
            return;
          case 62:
            this.readToken_gt();
            return;
          case 61:
          case 33:
            this.readToken_eq_excl(code2);
            return;
          case 126:
            this.finishOp(36, 1);
            return;
          case 64:
            this.readToken_atSign();
            return;
          case 35:
            this.readToken_numberSign();
            return;
          case 92:
            this.readWord();
            return;
          default:
            if (isIdentifierStart(code2)) {
              this.readWord(code2);
              return;
            }
        }
        throw this.raise(Errors.InvalidOrUnexpectedToken, this.state.curPosition(), {
          unexpected: String.fromCodePoint(code2)
        });
      }
      finishOp(type, size) {
        const str = this.input.slice(this.state.pos, this.state.pos + size);
        this.state.pos += size;
        this.finishToken(type, str);
      }
      readRegexp() {
        const startLoc = this.state.startLoc;
        const start2 = this.state.start + 1;
        let escaped, inClass;
        let {
          pos
        } = this.state;
        for (; ; ++pos) {
          if (pos >= this.length) {
            throw this.raise(Errors.UnterminatedRegExp, createPositionWithColumnOffset(startLoc, 1));
          }
          const ch = this.input.charCodeAt(pos);
          if (isNewLine(ch)) {
            throw this.raise(Errors.UnterminatedRegExp, createPositionWithColumnOffset(startLoc, 1));
          }
          if (escaped) {
            escaped = false;
          } else {
            if (ch === 91) {
              inClass = true;
            } else if (ch === 93 && inClass) {
              inClass = false;
            } else if (ch === 47 && !inClass) {
              break;
            }
            escaped = ch === 92;
          }
        }
        const content = this.input.slice(start2, pos);
        ++pos;
        let mods = "";
        const nextPos = () => createPositionWithColumnOffset(startLoc, pos + 2 - start2);
        while (pos < this.length) {
          const cp = this.codePointAtPos(pos);
          const char = String.fromCharCode(cp);
          if (VALID_REGEX_FLAGS.has(cp)) {
            if (cp === 118) {
              if (mods.includes("u")) {
                this.raise(Errors.IncompatibleRegExpUVFlags, nextPos());
              }
            } else if (cp === 117) {
              if (mods.includes("v")) {
                this.raise(Errors.IncompatibleRegExpUVFlags, nextPos());
              }
            }
            if (mods.includes(char)) {
              this.raise(Errors.DuplicateRegExpFlags, nextPos());
            }
          } else if (isIdentifierChar(cp) || cp === 92) {
            this.raise(Errors.MalformedRegExpFlags, nextPos());
          } else {
            break;
          }
          ++pos;
          mods += char;
        }
        this.state.pos = pos;
        this.finishToken(138, {
          pattern: content,
          flags: mods
        });
      }
      readInt(radix, len, forceLen = false, allowNumSeparator = true) {
        const {
          n,
          pos
        } = readInt(this.input, this.state.pos, this.state.lineStart, this.state.curLine, radix, len, forceLen, allowNumSeparator, this.errorHandlers_readInt, false);
        this.state.pos = pos;
        return n;
      }
      readRadixNumber(radix) {
        const start2 = this.state.pos;
        const startLoc = this.state.curPosition();
        let isBigInt = false;
        this.state.pos += 2;
        const val = this.readInt(radix);
        if (val == null) {
          this.raise(Errors.InvalidDigit, createPositionWithColumnOffset(startLoc, 2), {
            radix
          });
        }
        const next = this.input.charCodeAt(this.state.pos);
        if (next === 110) {
          ++this.state.pos;
          isBigInt = true;
        } else if (next === 109) {
          throw this.raise(Errors.InvalidDecimal, startLoc);
        }
        if (isIdentifierStart(this.codePointAtPos(this.state.pos))) {
          throw this.raise(Errors.NumberIdentifier, this.state.curPosition());
        }
        if (isBigInt) {
          const str = this.input.slice(start2, this.state.pos).replace(/[_n]/g, "");
          this.finishToken(136, str);
          return;
        }
        this.finishToken(135, val);
      }
      readNumber(startsWithDot) {
        const start2 = this.state.pos;
        const startLoc = this.state.curPosition();
        let isFloat = false;
        let isBigInt = false;
        let hasExponent = false;
        let isOctal = false;
        if (!startsWithDot && this.readInt(10) === null) {
          this.raise(Errors.InvalidNumber, this.state.curPosition());
        }
        const hasLeadingZero = this.state.pos - start2 >= 2 && this.input.charCodeAt(start2) === 48;
        if (hasLeadingZero) {
          const integer = this.input.slice(start2, this.state.pos);
          this.recordStrictModeErrors(Errors.StrictOctalLiteral, startLoc);
          if (!this.state.strict) {
            const underscorePos = integer.indexOf("_");
            if (underscorePos > 0) {
              this.raise(Errors.ZeroDigitNumericSeparator, createPositionWithColumnOffset(startLoc, underscorePos));
            }
          }
          isOctal = hasLeadingZero && !/[89]/.test(integer);
        }
        let next = this.input.charCodeAt(this.state.pos);
        if (next === 46 && !isOctal) {
          ++this.state.pos;
          this.readInt(10);
          isFloat = true;
          next = this.input.charCodeAt(this.state.pos);
        }
        if ((next === 69 || next === 101) && !isOctal) {
          next = this.input.charCodeAt(++this.state.pos);
          if (next === 43 || next === 45) {
            ++this.state.pos;
          }
          if (this.readInt(10) === null) {
            this.raise(Errors.InvalidOrMissingExponent, startLoc);
          }
          isFloat = true;
          hasExponent = true;
          next = this.input.charCodeAt(this.state.pos);
        }
        if (next === 110) {
          if (isFloat || hasLeadingZero) {
            this.raise(Errors.InvalidBigIntLiteral, startLoc);
          }
          ++this.state.pos;
          isBigInt = true;
        }
        if (next === 109) {
          this.expectPlugin("decimal", this.state.curPosition());
          if (hasExponent || hasLeadingZero) {
            this.raise(Errors.InvalidDecimal, startLoc);
          }
          ++this.state.pos;
          var isDecimal = true;
        }
        if (isIdentifierStart(this.codePointAtPos(this.state.pos))) {
          throw this.raise(Errors.NumberIdentifier, this.state.curPosition());
        }
        const str = this.input.slice(start2, this.state.pos).replace(/[_mn]/g, "");
        if (isBigInt) {
          this.finishToken(136, str);
          return;
        }
        if (isDecimal) {
          this.finishToken(137, str);
          return;
        }
        const val = isOctal ? parseInt(str, 8) : parseFloat(str);
        this.finishToken(135, val);
      }
      readCodePoint(throwOnInvalid) {
        const {
          code: code2,
          pos
        } = readCodePoint(this.input, this.state.pos, this.state.lineStart, this.state.curLine, throwOnInvalid, this.errorHandlers_readCodePoint);
        this.state.pos = pos;
        return code2;
      }
      readString(quote2) {
        const {
          str,
          pos,
          curLine,
          lineStart: lineStart4
        } = readStringContents(quote2 === 34 ? "double" : "single", this.input, this.state.pos + 1, this.state.lineStart, this.state.curLine, this.errorHandlers_readStringContents_string);
        this.state.pos = pos + 1;
        this.state.lineStart = lineStart4;
        this.state.curLine = curLine;
        this.finishToken(134, str);
      }
      readTemplateContinuation() {
        if (!this.match(8)) {
          this.unexpected(null, 8);
        }
        this.state.pos--;
        this.readTemplateToken();
      }
      readTemplateToken() {
        const opening = this.input[this.state.pos];
        const {
          str,
          firstInvalidLoc,
          pos,
          curLine,
          lineStart: lineStart4
        } = readStringContents("template", this.input, this.state.pos + 1, this.state.lineStart, this.state.curLine, this.errorHandlers_readStringContents_template);
        this.state.pos = pos + 1;
        this.state.lineStart = lineStart4;
        this.state.curLine = curLine;
        if (firstInvalidLoc) {
          this.state.firstInvalidTemplateEscapePos = new Position(firstInvalidLoc.curLine, firstInvalidLoc.pos - firstInvalidLoc.lineStart, this.sourceToOffsetPos(firstInvalidLoc.pos));
        }
        if (this.input.codePointAt(pos) === 96) {
          this.finishToken(24, firstInvalidLoc ? null : opening + str + "`");
        } else {
          this.state.pos++;
          this.finishToken(25, firstInvalidLoc ? null : opening + str + "${");
        }
      }
      recordStrictModeErrors(toParseError, at) {
        const index = at.index;
        if (this.state.strict && !this.state.strictErrors.has(index)) {
          this.raise(toParseError, at);
        } else {
          this.state.strictErrors.set(index, [toParseError, at]);
        }
      }
      readWord1(firstCode) {
        this.state.containsEsc = false;
        let word = "";
        const start2 = this.state.pos;
        let chunkStart = this.state.pos;
        if (firstCode !== void 0) {
          this.state.pos += firstCode <= 65535 ? 1 : 2;
        }
        while (this.state.pos < this.length) {
          const ch = this.codePointAtPos(this.state.pos);
          if (isIdentifierChar(ch)) {
            this.state.pos += ch <= 65535 ? 1 : 2;
          } else if (ch === 92) {
            this.state.containsEsc = true;
            word += this.input.slice(chunkStart, this.state.pos);
            const escStart = this.state.curPosition();
            const identifierCheck = this.state.pos === start2 ? isIdentifierStart : isIdentifierChar;
            if (this.input.charCodeAt(++this.state.pos) !== 117) {
              this.raise(Errors.MissingUnicodeEscape, this.state.curPosition());
              chunkStart = this.state.pos - 1;
              continue;
            }
            ++this.state.pos;
            const esc = this.readCodePoint(true);
            if (esc !== null) {
              if (!identifierCheck(esc)) {
                this.raise(Errors.EscapedCharNotAnIdentifier, escStart);
              }
              word += String.fromCodePoint(esc);
            }
            chunkStart = this.state.pos;
          } else {
            break;
          }
        }
        return word + this.input.slice(chunkStart, this.state.pos);
      }
      readWord(firstCode) {
        const word = this.readWord1(firstCode);
        const type = keywords$1.get(word);
        if (type !== void 0) {
          this.finishToken(type, tokenLabelName(type));
        } else {
          this.finishToken(132, word);
        }
      }
      checkKeywordEscapes() {
        const {
          type
        } = this.state;
        if (tokenIsKeyword(type) && this.state.containsEsc) {
          this.raise(Errors.InvalidEscapedReservedWord, this.state.startLoc, {
            reservedWord: tokenLabelName(type)
          });
        }
      }
      raise(toParseError, at, details = {}) {
        const loc = at instanceof Position ? at : at.loc.start;
        const error = toParseError(loc, details);
        if (!(this.optionFlags & 2048)) throw error;
        if (!this.isLookahead) this.state.errors.push(error);
        return error;
      }
      raiseOverwrite(toParseError, at, details = {}) {
        const loc = at instanceof Position ? at : at.loc.start;
        const pos = loc.index;
        const errors = this.state.errors;
        for (let i = errors.length - 1; i >= 0; i--) {
          const error = errors[i];
          if (error.loc.index === pos) {
            return errors[i] = toParseError(loc, details);
          }
          if (error.loc.index < pos) break;
        }
        return this.raise(toParseError, at, details);
      }
      updateContext(prevType) {
      }
      unexpected(loc, type) {
        throw this.raise(Errors.UnexpectedToken, loc != null ? loc : this.state.startLoc, {
          expected: type ? tokenLabelName(type) : null
        });
      }
      expectPlugin(pluginName, loc) {
        if (this.hasPlugin(pluginName)) {
          return true;
        }
        throw this.raise(Errors.MissingPlugin, loc != null ? loc : this.state.startLoc, {
          missingPlugin: [pluginName]
        });
      }
      expectOnePlugin(pluginNames) {
        if (!pluginNames.some((name) => this.hasPlugin(name))) {
          throw this.raise(Errors.MissingOneOfPlugins, this.state.startLoc, {
            missingPlugin: pluginNames
          });
        }
      }
      errorBuilder(error) {
        return (pos, lineStart4, curLine) => {
          this.raise(error, buildPosition(pos, lineStart4, curLine));
        };
      }
    };
    var ClassScope = class {
      constructor() {
        this.privateNames = /* @__PURE__ */ new Set();
        this.loneAccessors = /* @__PURE__ */ new Map();
        this.undefinedPrivateNames = /* @__PURE__ */ new Map();
      }
    };
    var ClassScopeHandler = class {
      constructor(parser) {
        this.parser = void 0;
        this.stack = [];
        this.undefinedPrivateNames = /* @__PURE__ */ new Map();
        this.parser = parser;
      }
      current() {
        return this.stack[this.stack.length - 1];
      }
      enter() {
        this.stack.push(new ClassScope());
      }
      exit() {
        const oldClassScope = this.stack.pop();
        const current = this.current();
        for (const [name, loc] of Array.from(oldClassScope.undefinedPrivateNames)) {
          if (current) {
            if (!current.undefinedPrivateNames.has(name)) {
              current.undefinedPrivateNames.set(name, loc);
            }
          } else {
            this.parser.raise(Errors.InvalidPrivateFieldResolution, loc, {
              identifierName: name
            });
          }
        }
      }
      declarePrivateName(name, elementType, loc) {
        const {
          privateNames,
          loneAccessors,
          undefinedPrivateNames
        } = this.current();
        let redefined = privateNames.has(name);
        if (elementType & 3) {
          const accessor = redefined && loneAccessors.get(name);
          if (accessor) {
            const oldStatic = accessor & 4;
            const newStatic = elementType & 4;
            const oldKind = accessor & 3;
            const newKind = elementType & 3;
            redefined = oldKind === newKind || oldStatic !== newStatic;
            if (!redefined) loneAccessors.delete(name);
          } else if (!redefined) {
            loneAccessors.set(name, elementType);
          }
        }
        if (redefined) {
          this.parser.raise(Errors.PrivateNameRedeclaration, loc, {
            identifierName: name
          });
        }
        privateNames.add(name);
        undefinedPrivateNames.delete(name);
      }
      usePrivateName(name, loc) {
        let classScope;
        for (classScope of this.stack) {
          if (classScope.privateNames.has(name)) return;
        }
        if (classScope) {
          classScope.undefinedPrivateNames.set(name, loc);
        } else {
          this.parser.raise(Errors.InvalidPrivateFieldResolution, loc, {
            identifierName: name
          });
        }
      }
    };
    var ExpressionScope = class {
      constructor(type = 0) {
        this.type = type;
      }
      canBeArrowParameterDeclaration() {
        return this.type === 2 || this.type === 1;
      }
      isCertainlyParameterDeclaration() {
        return this.type === 3;
      }
    };
    var ArrowHeadParsingScope = class extends ExpressionScope {
      constructor(type) {
        super(type);
        this.declarationErrors = /* @__PURE__ */ new Map();
      }
      recordDeclarationError(ParsingErrorClass, at) {
        const index = at.index;
        this.declarationErrors.set(index, [ParsingErrorClass, at]);
      }
      clearDeclarationError(index) {
        this.declarationErrors.delete(index);
      }
      iterateErrors(iterator) {
        this.declarationErrors.forEach(iterator);
      }
    };
    var ExpressionScopeHandler = class {
      constructor(parser) {
        this.parser = void 0;
        this.stack = [new ExpressionScope()];
        this.parser = parser;
      }
      enter(scope) {
        this.stack.push(scope);
      }
      exit() {
        this.stack.pop();
      }
      recordParameterInitializerError(toParseError, node) {
        const origin = node.loc.start;
        const {
          stack
        } = this;
        let i = stack.length - 1;
        let scope = stack[i];
        while (!scope.isCertainlyParameterDeclaration()) {
          if (scope.canBeArrowParameterDeclaration()) {
            scope.recordDeclarationError(toParseError, origin);
          } else {
            return;
          }
          scope = stack[--i];
        }
        this.parser.raise(toParseError, origin);
      }
      recordArrowParameterBindingError(error, node) {
        const {
          stack
        } = this;
        const scope = stack[stack.length - 1];
        const origin = node.loc.start;
        if (scope.isCertainlyParameterDeclaration()) {
          this.parser.raise(error, origin);
        } else if (scope.canBeArrowParameterDeclaration()) {
          scope.recordDeclarationError(error, origin);
        } else {
          return;
        }
      }
      recordAsyncArrowParametersError(at) {
        const {
          stack
        } = this;
        let i = stack.length - 1;
        let scope = stack[i];
        while (scope.canBeArrowParameterDeclaration()) {
          if (scope.type === 2) {
            scope.recordDeclarationError(Errors.AwaitBindingIdentifier, at);
          }
          scope = stack[--i];
        }
      }
      validateAsPattern() {
        const {
          stack
        } = this;
        const currentScope = stack[stack.length - 1];
        if (!currentScope.canBeArrowParameterDeclaration()) return;
        currentScope.iterateErrors(([toParseError, loc]) => {
          this.parser.raise(toParseError, loc);
          let i = stack.length - 2;
          let scope = stack[i];
          while (scope.canBeArrowParameterDeclaration()) {
            scope.clearDeclarationError(loc.index);
            scope = stack[--i];
          }
        });
      }
    };
    function newParameterDeclarationScope() {
      return new ExpressionScope(3);
    }
    function newArrowHeadScope() {
      return new ArrowHeadParsingScope(1);
    }
    function newAsyncArrowScope() {
      return new ArrowHeadParsingScope(2);
    }
    function newExpressionScope() {
      return new ExpressionScope();
    }
    var UtilParser = class extends Tokenizer {
      addExtra(node, key, value, enumerable = true) {
        if (!node) return;
        let {
          extra
        } = node;
        if (extra == null) {
          extra = {};
          node.extra = extra;
        }
        if (enumerable) {
          extra[key] = value;
        } else {
          Object.defineProperty(extra, key, {
            enumerable,
            value
          });
        }
      }
      isContextual(token) {
        return this.state.type === token && !this.state.containsEsc;
      }
      isUnparsedContextual(nameStart, name) {
        if (this.input.startsWith(name, nameStart)) {
          const nextCh = this.input.charCodeAt(nameStart + name.length);
          return !(isIdentifierChar(nextCh) || (nextCh & 64512) === 55296);
        }
        return false;
      }
      isLookaheadContextual(name) {
        const next = this.nextTokenStart();
        return this.isUnparsedContextual(next, name);
      }
      eatContextual(token) {
        if (this.isContextual(token)) {
          this.next();
          return true;
        }
        return false;
      }
      expectContextual(token, toParseError) {
        if (!this.eatContextual(token)) {
          if (toParseError != null) {
            throw this.raise(toParseError, this.state.startLoc);
          }
          this.unexpected(null, token);
        }
      }
      canInsertSemicolon() {
        return this.match(140) || this.match(8) || this.hasPrecedingLineBreak();
      }
      hasPrecedingLineBreak() {
        return hasNewLine(this.input, this.offsetToSourcePos(this.state.lastTokEndLoc.index), this.state.start);
      }
      hasFollowingLineBreak() {
        return hasNewLine(this.input, this.state.end, this.nextTokenStart());
      }
      isLineTerminator() {
        return this.eat(13) || this.canInsertSemicolon();
      }
      semicolon(allowAsi = true) {
        if (allowAsi ? this.isLineTerminator() : this.eat(13)) return;
        this.raise(Errors.MissingSemicolon, this.state.lastTokEndLoc);
      }
      expect(type, loc) {
        if (!this.eat(type)) {
          this.unexpected(loc, type);
        }
      }
      tryParse(fn, oldState = this.state.clone()) {
        const abortSignal = {
          node: null
        };
        try {
          const node = fn((node2 = null) => {
            abortSignal.node = node2;
            throw abortSignal;
          });
          if (this.state.errors.length > oldState.errors.length) {
            const failState = this.state;
            this.state = oldState;
            this.state.tokensLength = failState.tokensLength;
            return {
              node,
              error: failState.errors[oldState.errors.length],
              thrown: false,
              aborted: false,
              failState
            };
          }
          return {
            node,
            error: null,
            thrown: false,
            aborted: false,
            failState: null
          };
        } catch (error) {
          const failState = this.state;
          this.state = oldState;
          if (error instanceof SyntaxError) {
            return {
              node: null,
              error,
              thrown: true,
              aborted: false,
              failState
            };
          }
          if (error === abortSignal) {
            return {
              node: abortSignal.node,
              error: null,
              thrown: false,
              aborted: true,
              failState
            };
          }
          throw error;
        }
      }
      checkExpressionErrors(refExpressionErrors, andThrow) {
        if (!refExpressionErrors) return false;
        const {
          shorthandAssignLoc,
          doubleProtoLoc,
          privateKeyLoc,
          optionalParametersLoc,
          voidPatternLoc
        } = refExpressionErrors;
        const hasErrors = !!shorthandAssignLoc || !!doubleProtoLoc || !!optionalParametersLoc || !!privateKeyLoc || !!voidPatternLoc;
        if (!andThrow) {
          return hasErrors;
        }
        if (shorthandAssignLoc != null) {
          this.raise(Errors.InvalidCoverInitializedName, shorthandAssignLoc);
        }
        if (doubleProtoLoc != null) {
          this.raise(Errors.DuplicateProto, doubleProtoLoc);
        }
        if (privateKeyLoc != null) {
          this.raise(Errors.UnexpectedPrivateField, privateKeyLoc);
        }
        if (optionalParametersLoc != null) {
          this.unexpected(optionalParametersLoc);
        }
        if (voidPatternLoc != null) {
          this.raise(Errors.InvalidCoverDiscardElement, voidPatternLoc);
        }
      }
      isLiteralPropertyName() {
        return tokenIsLiteralPropertyName(this.state.type);
      }
      isPrivateName(node) {
        return node.type === "PrivateName";
      }
      getPrivateNameSV(node) {
        return node.id.name;
      }
      hasPropertyAsPrivateName(node) {
        return (node.type === "MemberExpression" || node.type === "OptionalMemberExpression") && this.isPrivateName(node.property);
      }
      isObjectProperty(node) {
        return node.type === "ObjectProperty";
      }
      isObjectMethod(node) {
        return node.type === "ObjectMethod";
      }
      initializeScopes(inModule = this.options.sourceType === "module") {
        const oldLabels = this.state.labels;
        this.state.labels = [];
        const oldExportedIdentifiers = this.exportedIdentifiers;
        this.exportedIdentifiers = /* @__PURE__ */ new Set();
        const oldInModule = this.inModule;
        this.inModule = inModule;
        const oldScope = this.scope;
        const ScopeHandler2 = this.getScopeHandler();
        this.scope = new ScopeHandler2(this, inModule);
        const oldProdParam = this.prodParam;
        this.prodParam = new ProductionParameterHandler();
        const oldClassScope = this.classScope;
        this.classScope = new ClassScopeHandler(this);
        const oldExpressionScope = this.expressionScope;
        this.expressionScope = new ExpressionScopeHandler(this);
        return () => {
          this.state.labels = oldLabels;
          this.exportedIdentifiers = oldExportedIdentifiers;
          this.inModule = oldInModule;
          this.scope = oldScope;
          this.prodParam = oldProdParam;
          this.classScope = oldClassScope;
          this.expressionScope = oldExpressionScope;
        };
      }
      enterInitialScopes() {
        let paramFlags = 0;
        if (this.inModule || this.optionFlags & 1) {
          paramFlags |= 2;
        }
        if (this.optionFlags & 32) {
          paramFlags |= 1;
        }
        const isCommonJS = !this.inModule && this.options.sourceType === "commonjs";
        if (isCommonJS || this.optionFlags & 2) {
          paramFlags |= 4;
        }
        this.prodParam.enter(paramFlags);
        let scopeFlags = isCommonJS ? 514 : 1;
        if (this.optionFlags & 4) {
          scopeFlags |= 512;
        }
        this.scope.enter(scopeFlags);
      }
      checkDestructuringPrivate(refExpressionErrors) {
        const {
          privateKeyLoc
        } = refExpressionErrors;
        if (privateKeyLoc !== null) {
          this.expectPlugin("destructuringPrivate", privateKeyLoc);
        }
      }
    };
    var ExpressionErrors = class {
      constructor() {
        this.shorthandAssignLoc = null;
        this.doubleProtoLoc = null;
        this.privateKeyLoc = null;
        this.optionalParametersLoc = null;
        this.voidPatternLoc = null;
      }
    };
    var Node = class {
      constructor(parser, pos, loc) {
        this.type = "";
        this.start = pos;
        this.end = 0;
        this.loc = new SourceLocation(loc);
        if ((parser == null ? void 0 : parser.optionFlags) & 128) this.range = [pos, 0];
        if (parser != null && parser.filename) this.loc.filename = parser.filename;
      }
    };
    var NodePrototype = Node.prototype;
    NodePrototype.__clone = function() {
      const newNode = new Node(void 0, this.start, this.loc.start);
      const keys = Object.keys(this);
      for (let i = 0, length = keys.length; i < length; i++) {
        const key = keys[i];
        if (key !== "leadingComments" && key !== "trailingComments" && key !== "innerComments") {
          newNode[key] = this[key];
        }
      }
      return newNode;
    };
    var NodeUtils = class extends UtilParser {
      startNode() {
        const loc = this.state.startLoc;
        return new Node(this, loc.index, loc);
      }
      startNodeAt(loc) {
        return new Node(this, loc.index, loc);
      }
      startNodeAtNode(type) {
        return this.startNodeAt(type.loc.start);
      }
      finishNode(node, type) {
        return this.finishNodeAt(node, type, this.state.lastTokEndLoc);
      }
      finishNodeAt(node, type, endLoc) {
        node.type = type;
        node.end = endLoc.index;
        node.loc.end = endLoc;
        if (this.optionFlags & 128) node.range[1] = endLoc.index;
        if (this.optionFlags & 4096) {
          this.processComment(node);
        }
        return node;
      }
      resetStartLocation(node, startLoc) {
        node.start = startLoc.index;
        node.loc.start = startLoc;
        if (this.optionFlags & 128) node.range[0] = startLoc.index;
      }
      resetEndLocation(node, endLoc = this.state.lastTokEndLoc) {
        node.end = endLoc.index;
        node.loc.end = endLoc;
        if (this.optionFlags & 128) node.range[1] = endLoc.index;
      }
      resetStartLocationFromNode(node, locationNode) {
        this.resetStartLocation(node, locationNode.loc.start);
      }
      castNodeTo(node, type) {
        node.type = type;
        return node;
      }
      cloneIdentifier(node) {
        const {
          type,
          start: start2,
          end,
          loc,
          range: range2,
          name
        } = node;
        const cloned = Object.create(NodePrototype);
        cloned.type = type;
        cloned.start = start2;
        cloned.end = end;
        cloned.loc = loc;
        cloned.range = range2;
        cloned.name = name;
        if (node.extra) cloned.extra = node.extra;
        return cloned;
      }
      cloneStringLiteral(node) {
        const {
          type,
          start: start2,
          end,
          loc,
          range: range2,
          extra
        } = node;
        const cloned = Object.create(NodePrototype);
        cloned.type = type;
        cloned.start = start2;
        cloned.end = end;
        cloned.loc = loc;
        cloned.range = range2;
        cloned.extra = extra;
        cloned.value = node.value;
        return cloned;
      }
    };
    var unwrapParenthesizedExpression = (node) => {
      return node.type === "ParenthesizedExpression" ? unwrapParenthesizedExpression(node.expression) : node;
    };
    var LValParser = class extends NodeUtils {
      toAssignable(node, isLHS = false) {
        var _node$extra, _node$extra3;
        let parenthesized = void 0;
        if (node.type === "ParenthesizedExpression" || (_node$extra = node.extra) != null && _node$extra.parenthesized) {
          parenthesized = unwrapParenthesizedExpression(node);
          if (isLHS) {
            if (parenthesized.type === "Identifier") {
              this.expressionScope.recordArrowParameterBindingError(Errors.InvalidParenthesizedAssignment, node);
            } else if (parenthesized.type !== "CallExpression" && parenthesized.type !== "MemberExpression" && !this.isOptionalMemberExpression(parenthesized)) {
              this.raise(Errors.InvalidParenthesizedAssignment, node);
            }
          } else {
            this.raise(Errors.InvalidParenthesizedAssignment, node);
          }
        }
        switch (node.type) {
          case "Identifier":
          case "ObjectPattern":
          case "ArrayPattern":
          case "AssignmentPattern":
          case "RestElement":
          case "VoidPattern":
            break;
          case "ObjectExpression":
            this.castNodeTo(node, "ObjectPattern");
            for (let i = 0, length = node.properties.length, last = length - 1; i < length; i++) {
              var _node$extra2;
              const prop = node.properties[i];
              const isLast = i === last;
              this.toAssignableObjectExpressionProp(prop, isLast, isLHS);
              if (isLast && prop.type === "RestElement" && (_node$extra2 = node.extra) != null && _node$extra2.trailingCommaLoc) {
                this.raise(Errors.RestTrailingComma, node.extra.trailingCommaLoc);
              }
            }
            break;
          case "ObjectProperty": {
            const {
              key,
              value
            } = node;
            if (this.isPrivateName(key)) {
              this.classScope.usePrivateName(this.getPrivateNameSV(key), key.loc.start);
            }
            this.toAssignable(value, isLHS);
            break;
          }
          case "SpreadElement": {
            throw new Error("Internal @babel/parser error (this is a bug, please report it). SpreadElement should be converted by .toAssignable's caller.");
          }
          case "ArrayExpression":
            this.castNodeTo(node, "ArrayPattern");
            this.toAssignableList(node.elements, (_node$extra3 = node.extra) == null ? void 0 : _node$extra3.trailingCommaLoc, isLHS);
            break;
          case "AssignmentExpression":
            if (node.operator !== "=") {
              this.raise(Errors.MissingEqInAssignment, node.left.loc.end);
            }
            this.castNodeTo(node, "AssignmentPattern");
            delete node.operator;
            if (node.left.type === "VoidPattern") {
              this.raise(Errors.VoidPatternInitializer, node.left);
            }
            this.toAssignable(node.left, isLHS);
            break;
          case "ParenthesizedExpression":
            this.toAssignable(parenthesized, isLHS);
            break;
        }
      }
      toAssignableObjectExpressionProp(prop, isLast, isLHS) {
        if (prop.type === "ObjectMethod") {
          this.raise(prop.kind === "get" || prop.kind === "set" ? Errors.PatternHasAccessor : Errors.PatternHasMethod, prop.key);
        } else if (prop.type === "SpreadElement") {
          this.castNodeTo(prop, "RestElement");
          const arg = prop.argument;
          this.checkToRestConversion(arg, false);
          this.toAssignable(arg, isLHS);
          if (!isLast) {
            this.raise(Errors.RestTrailingComma, prop);
          }
        } else {
          this.toAssignable(prop, isLHS);
        }
      }
      toAssignableList(exprList, trailingCommaLoc, isLHS) {
        const end = exprList.length - 1;
        for (let i = 0; i <= end; i++) {
          const elt = exprList[i];
          if (!elt) continue;
          this.toAssignableListItem(exprList, i, isLHS);
          if (elt.type === "RestElement") {
            if (i < end) {
              this.raise(Errors.RestTrailingComma, elt);
            } else if (trailingCommaLoc) {
              this.raise(Errors.RestTrailingComma, trailingCommaLoc);
            }
          }
        }
      }
      toAssignableListItem(exprList, index, isLHS) {
        const node = exprList[index];
        if (node.type === "SpreadElement") {
          this.castNodeTo(node, "RestElement");
          const arg = node.argument;
          this.checkToRestConversion(arg, true);
          this.toAssignable(arg, isLHS);
        } else {
          this.toAssignable(node, isLHS);
        }
      }
      isAssignable(node, isBinding) {
        switch (node.type) {
          case "Identifier":
          case "ObjectPattern":
          case "ArrayPattern":
          case "AssignmentPattern":
          case "RestElement":
          case "VoidPattern":
            return true;
          case "ObjectExpression": {
            const last = node.properties.length - 1;
            return node.properties.every((prop, i) => {
              return prop.type !== "ObjectMethod" && (i === last || prop.type !== "SpreadElement") && this.isAssignable(prop);
            });
          }
          case "ObjectProperty":
            return this.isAssignable(node.value);
          case "SpreadElement":
            return this.isAssignable(node.argument);
          case "ArrayExpression":
            return node.elements.every((element) => element === null || this.isAssignable(element));
          case "AssignmentExpression":
            return node.operator === "=";
          case "ParenthesizedExpression":
            return this.isAssignable(node.expression);
          case "MemberExpression":
          case "OptionalMemberExpression":
            return !isBinding;
          default:
            return false;
        }
      }
      toReferencedList(exprList, isParenthesizedExpr) {
        return exprList;
      }
      toReferencedListDeep(exprList, isParenthesizedExpr) {
        this.toReferencedList(exprList, isParenthesizedExpr);
        for (const expr of exprList) {
          if ((expr == null ? void 0 : expr.type) === "ArrayExpression") {
            this.toReferencedListDeep(expr.elements);
          }
        }
      }
      parseSpread(refExpressionErrors) {
        const node = this.startNode();
        this.next();
        node.argument = this.parseMaybeAssignAllowIn(refExpressionErrors, void 0);
        return this.finishNode(node, "SpreadElement");
      }
      parseRestBinding() {
        const node = this.startNode();
        this.next();
        const argument = this.parseBindingAtom();
        if (argument.type === "VoidPattern") {
          this.raise(Errors.UnexpectedVoidPattern, argument);
        }
        node.argument = argument;
        return this.finishNode(node, "RestElement");
      }
      parseBindingAtom() {
        switch (this.state.type) {
          case 0: {
            const node = this.startNode();
            this.next();
            node.elements = this.parseBindingList(3, 93, 1);
            return this.finishNode(node, "ArrayPattern");
          }
          case 5:
            return this.parseObjectLike(8, true);
          case 88:
            return this.parseVoidPattern(null);
        }
        return this.parseIdentifier();
      }
      parseBindingList(close2, closeCharCode, flags) {
        const allowEmpty = flags & 1;
        const elts = [];
        let first = true;
        while (!this.eat(close2)) {
          if (first) {
            first = false;
          } else {
            this.expect(12);
          }
          if (allowEmpty && this.match(12)) {
            elts.push(null);
          } else if (this.eat(close2)) {
            break;
          } else if (this.match(21)) {
            let rest = this.parseRestBinding();
            if (this.hasPlugin("flow") || flags & 2) {
              rest = this.parseFunctionParamType(rest);
            }
            elts.push(rest);
            if (!this.checkCommaAfterRest(closeCharCode)) {
              this.expect(close2);
              break;
            }
          } else {
            const decorators = [];
            if (flags & 2) {
              if (this.match(26) && this.hasPlugin("decorators")) {
                this.raise(Errors.UnsupportedParameterDecorator, this.state.startLoc);
              }
              while (this.match(26)) {
                decorators.push(this.parseDecorator());
              }
            }
            elts.push(this.parseBindingElement(flags, decorators));
          }
        }
        return elts;
      }
      parseBindingRestProperty(prop) {
        this.next();
        if (this.hasPlugin("discardBinding") && this.match(88)) {
          prop.argument = this.parseVoidPattern(null);
          this.raise(Errors.UnexpectedVoidPattern, prop.argument);
        } else {
          prop.argument = this.parseIdentifier();
        }
        this.checkCommaAfterRest(125);
        return this.finishNode(prop, "RestElement");
      }
      parseBindingProperty() {
        const {
          type,
          startLoc
        } = this.state;
        if (type === 21) {
          return this.parseBindingRestProperty(this.startNode());
        }
        const prop = this.startNode();
        if (type === 139) {
          this.expectPlugin("destructuringPrivate", startLoc);
          this.classScope.usePrivateName(this.state.value, startLoc);
          prop.key = this.parsePrivateName();
        } else {
          this.parsePropertyName(prop);
        }
        prop.method = false;
        return this.parseObjPropValue(prop, startLoc, false, false, true, false);
      }
      parseBindingElement(flags, decorators) {
        const left = this.parseMaybeDefault();
        if (this.hasPlugin("flow") || flags & 2) {
          this.parseFunctionParamType(left);
        }
        if (decorators.length) {
          left.decorators = decorators;
          this.resetStartLocationFromNode(left, decorators[0]);
        }
        const elt = this.parseMaybeDefault(left.loc.start, left);
        return elt;
      }
      parseFunctionParamType(param) {
        return param;
      }
      parseMaybeDefault(startLoc, left) {
        startLoc != null ? startLoc : startLoc = this.state.startLoc;
        left = left != null ? left : this.parseBindingAtom();
        if (!this.eat(29)) return left;
        const node = this.startNodeAt(startLoc);
        if (left.type === "VoidPattern") {
          this.raise(Errors.VoidPatternInitializer, left);
        }
        node.left = left;
        node.right = this.parseMaybeAssignAllowIn();
        return this.finishNode(node, "AssignmentPattern");
      }
      isValidLVal(type, disallowCallExpression, isUnparenthesizedInAssign, binding) {
        switch (type) {
          case "AssignmentPattern":
            return "left";
          case "RestElement":
            return "argument";
          case "ObjectProperty":
            return "value";
          case "ParenthesizedExpression":
            return "expression";
          case "ArrayPattern":
            return "elements";
          case "ObjectPattern":
            return "properties";
          case "VoidPattern":
            return true;
          case "CallExpression":
            if (!disallowCallExpression && !this.state.strict && this.optionFlags & 8192) {
              return true;
            }
        }
        return false;
      }
      isOptionalMemberExpression(expression) {
        return expression.type === "OptionalMemberExpression";
      }
      checkLVal(expression, ancestor, binding = 64, checkClashes = false, strictModeChanged = false, hasParenthesizedAncestor = false, disallowCallExpression = false) {
        var _expression$extra;
        const type = expression.type;
        if (this.isObjectMethod(expression)) return;
        const isOptionalMemberExpression = this.isOptionalMemberExpression(expression);
        if (isOptionalMemberExpression || type === "MemberExpression") {
          if (isOptionalMemberExpression) {
            this.expectPlugin("optionalChainingAssign", expression.loc.start);
            if (ancestor.type !== "AssignmentExpression") {
              this.raise(Errors.InvalidLhsOptionalChaining, expression, {
                ancestor
              });
            }
          }
          if (binding !== 64) {
            this.raise(Errors.InvalidPropertyBindingPattern, expression);
          }
          return;
        }
        if (type === "Identifier") {
          this.checkIdentifier(expression, binding, strictModeChanged);
          const {
            name
          } = expression;
          if (checkClashes) {
            if (checkClashes.has(name)) {
              this.raise(Errors.ParamDupe, expression);
            } else {
              checkClashes.add(name);
            }
          }
          return;
        } else if (type === "VoidPattern" && ancestor.type === "CatchClause") {
          this.raise(Errors.VoidPatternCatchClauseParam, expression);
        }
        const unwrappedExpression = unwrapParenthesizedExpression(expression);
        disallowCallExpression || (disallowCallExpression = unwrappedExpression.type === "CallExpression" && (unwrappedExpression.callee.type === "Import" || unwrappedExpression.callee.type === "Super"));
        const validity = this.isValidLVal(type, disallowCallExpression, !(hasParenthesizedAncestor || (_expression$extra = expression.extra) != null && _expression$extra.parenthesized) && ancestor.type === "AssignmentExpression", binding);
        if (validity === true) return;
        if (validity === false) {
          const ParseErrorClass = binding === 64 ? Errors.InvalidLhs : Errors.InvalidLhsBinding;
          this.raise(ParseErrorClass, expression, {
            ancestor
          });
          return;
        }
        let key, isParenthesizedExpression;
        if (typeof validity === "string") {
          key = validity;
          isParenthesizedExpression = type === "ParenthesizedExpression";
        } else {
          [key, isParenthesizedExpression] = validity;
        }
        const nextAncestor = type === "ArrayPattern" || type === "ObjectPattern" ? {
          type
        } : ancestor;
        const val = expression[key];
        if (Array.isArray(val)) {
          for (const child of val) {
            if (child) {
              this.checkLVal(child, nextAncestor, binding, checkClashes, strictModeChanged, isParenthesizedExpression, true);
            }
          }
        } else if (val) {
          this.checkLVal(val, nextAncestor, binding, checkClashes, strictModeChanged, isParenthesizedExpression, disallowCallExpression);
        }
      }
      checkIdentifier(at, bindingType, strictModeChanged = false) {
        if (this.state.strict && (strictModeChanged ? isStrictBindReservedWord(at.name, this.inModule) : isStrictBindOnlyReservedWord(at.name))) {
          if (bindingType === 64) {
            this.raise(Errors.StrictEvalArguments, at, {
              referenceName: at.name
            });
          } else {
            this.raise(Errors.StrictEvalArgumentsBinding, at, {
              bindingName: at.name
            });
          }
        }
        if (bindingType & 8192 && at.name === "let") {
          this.raise(Errors.LetInLexicalBinding, at);
        }
        if (!(bindingType & 64)) {
          this.declareNameFromIdentifier(at, bindingType);
        }
      }
      declareNameFromIdentifier(identifier, binding) {
        this.scope.declareName(identifier.name, binding, identifier.loc.start);
      }
      checkToRestConversion(node, allowPattern) {
        switch (node.type) {
          case "ParenthesizedExpression":
            this.checkToRestConversion(node.expression, allowPattern);
            break;
          case "Identifier":
          case "MemberExpression":
            break;
          case "ArrayExpression":
          case "ObjectExpression":
            if (allowPattern) break;
          default:
            this.raise(Errors.InvalidRestAssignmentPattern, node);
        }
      }
      checkCommaAfterRest(close2) {
        if (!this.match(12)) {
          return false;
        }
        this.raise(this.lookaheadCharCode() === close2 ? Errors.RestTrailingComma : Errors.ElementAfterRest, this.state.startLoc);
        return true;
      }
    };
    var keywordAndTSRelationalOperator = /in(?:stanceof)?|as|satisfies/y;
    function nonNull(x) {
      if (x == null) {
        throw new Error(`Unexpected ${x} value.`);
      }
      return x;
    }
    function assert(x) {
      if (!x) {
        throw new Error("Assert fail");
      }
    }
    var TSErrors = ParseErrorEnum`typescript`({
      AbstractMethodHasImplementation: ({
        methodName
      }) => `Method '${methodName}' cannot have an implementation because it is marked abstract.`,
      AbstractPropertyHasInitializer: ({
        propertyName
      }) => `Property '${propertyName}' cannot have an initializer because it is marked abstract.`,
      AccessorCannotBeOptional: "An 'accessor' property cannot be declared optional.",
      AccessorCannotDeclareThisParameter: "'get' and 'set' accessors cannot declare 'this' parameters.",
      AccessorCannotHaveTypeParameters: "An accessor cannot have type parameters.",
      ClassMethodHasDeclare: "Class methods cannot have the 'declare' modifier.",
      ClassMethodHasReadonly: "Class methods cannot have the 'readonly' modifier.",
      ConstInitializerMustBeStringOrNumericLiteralOrLiteralEnumReference: "A 'const' initializer in an ambient context must be a string or numeric literal or literal enum reference.",
      ConstructorHasTypeParameters: "Type parameters cannot appear on a constructor declaration.",
      DeclareAccessor: ({
        kind
      }) => `'declare' is not allowed in ${kind}ters.`,
      DeclareClassFieldHasInitializer: "Initializers are not allowed in ambient contexts.",
      DeclareFunctionHasImplementation: "An implementation cannot be declared in ambient contexts.",
      DuplicateAccessibilityModifier: ({
        modifier
      }) => `Accessibility modifier already seen: '${modifier}'.`,
      DuplicateModifier: ({
        modifier
      }) => `Duplicate modifier: '${modifier}'.`,
      EmptyHeritageClauseType: ({
        token
      }) => `'${token}' list cannot be empty.`,
      EmptyTypeArguments: "Type argument list cannot be empty.",
      EmptyTypeParameters: "Type parameter list cannot be empty.",
      ExpectedAmbientAfterExportDeclare: "'export declare' must be followed by an ambient declaration.",
      ImportAliasHasImportType: "An import alias can not use 'import type'.",
      ImportReflectionHasImportType: "An `import module` declaration can not use `type` modifier",
      IncompatibleModifiers: ({
        modifiers
      }) => `'${modifiers[0]}' modifier cannot be used with '${modifiers[1]}' modifier.`,
      IndexSignatureHasAbstract: "Index signatures cannot have the 'abstract' modifier.",
      IndexSignatureHasAccessibility: ({
        modifier
      }) => `Index signatures cannot have an accessibility modifier ('${modifier}').`,
      IndexSignatureHasDeclare: "Index signatures cannot have the 'declare' modifier.",
      IndexSignatureHasOverride: "'override' modifier cannot appear on an index signature.",
      IndexSignatureHasStatic: "Index signatures cannot have the 'static' modifier.",
      InitializerNotAllowedInAmbientContext: "Initializers are not allowed in ambient contexts.",
      InvalidHeritageClauseType: ({
        token
      }) => `'${token}' list can only include identifiers or qualified-names with optional type arguments.`,
      InvalidModifierOnAwaitUsingDeclaration: (modifier) => `'${modifier}' modifier cannot appear on an await using declaration.`,
      InvalidModifierOnTypeMember: ({
        modifier
      }) => `'${modifier}' modifier cannot appear on a type member.`,
      InvalidModifierOnTypeParameter: ({
        modifier
      }) => `'${modifier}' modifier cannot appear on a type parameter.`,
      InvalidModifierOnTypeParameterPositions: ({
        modifier
      }) => `'${modifier}' modifier can only appear on a type parameter of a class, interface or type alias.`,
      InvalidModifierOnUsingDeclaration: (modifier) => `'${modifier}' modifier cannot appear on a using declaration.`,
      InvalidModifiersOrder: ({
        orderedModifiers
      }) => `'${orderedModifiers[0]}' modifier must precede '${orderedModifiers[1]}' modifier.`,
      InvalidPropertyAccessAfterInstantiationExpression: "Invalid property access after an instantiation expression. You can either wrap the instantiation expression in parentheses, or delete the type arguments.",
      InvalidTupleMemberLabel: "Tuple members must be labeled with a simple identifier.",
      MissingInterfaceName: "'interface' declarations must be followed by an identifier.",
      NonAbstractClassHasAbstractMethod: "Abstract methods can only appear within an abstract class.",
      NonClassMethodPropertyHasAbstractModifier: "'abstract' modifier can only appear on a class, method, or property declaration.",
      OptionalTypeBeforeRequired: "A required element cannot follow an optional element.",
      OverrideNotInSubClass: "This member cannot have an 'override' modifier because its containing class does not extend another class.",
      PatternIsOptional: "A binding pattern parameter cannot be optional in an implementation signature.",
      PrivateElementHasAbstract: "Private elements cannot have the 'abstract' modifier.",
      PrivateElementHasAccessibility: ({
        modifier
      }) => `Private elements cannot have an accessibility modifier ('${modifier}').`,
      ReadonlyForMethodSignature: "'readonly' modifier can only appear on a property declaration or index signature.",
      ReservedArrowTypeParam: "This syntax is reserved in files with the .mts or .cts extension. Add a trailing comma, as in `<T,>() => ...`.",
      ReservedTypeAssertion: "This syntax is reserved in files with the .mts or .cts extension. Use an `as` expression instead.",
      SetAccessorCannotHaveOptionalParameter: "A 'set' accessor cannot have an optional parameter.",
      SetAccessorCannotHaveRestParameter: "A 'set' accessor cannot have rest parameter.",
      SetAccessorCannotHaveReturnType: "A 'set' accessor cannot have a return type annotation.",
      SingleTypeParameterWithoutTrailingComma: ({
        typeParameterName
      }) => `Single type parameter ${typeParameterName} should have a trailing comma. Example usage: <${typeParameterName},>.`,
      StaticBlockCannotHaveModifier: "Static class blocks cannot have any modifier.",
      TupleOptionalAfterType: "A labeled tuple optional element must be declared using a question mark after the name and before the colon (`name?: type`), rather than after the type (`name: type?`).",
      TypeAnnotationAfterAssign: "Type annotations must come before default assignments, e.g. instead of `age = 25: number` use `age: number = 25`.",
      TypeImportCannotSpecifyDefaultAndNamed: "A type-only import can specify a default import or named bindings, but not both.",
      TypeModifierIsUsedInTypeExports: "The 'type' modifier cannot be used on a named export when 'export type' is used on its export statement.",
      TypeModifierIsUsedInTypeImports: "The 'type' modifier cannot be used on a named import when 'import type' is used on its import statement.",
      UnexpectedParameterModifier: "A parameter property is only allowed in a constructor implementation.",
      UnexpectedReadonly: "'readonly' type modifier is only permitted on array and tuple literal types.",
      UnexpectedTypeAnnotation: "Did not expect a type annotation here.",
      UnexpectedTypeCastInParameter: "Unexpected type cast in parameter position.",
      UnsupportedImportTypeArgument: "Argument in a type import must be a string literal.",
      UnsupportedParameterPropertyKind: "A parameter property may not be declared using a binding pattern.",
      UnsupportedSignatureParameterKind: ({
        type
      }) => `Name in a signature must be an Identifier, ObjectPattern or ArrayPattern, instead got ${type}.`,
      UsingDeclarationInAmbientContext: (kind) => `'${kind}' declarations are not allowed in ambient contexts.`
    });
    function keywordTypeFromName(value) {
      switch (value) {
        case "any":
          return "TSAnyKeyword";
        case "boolean":
          return "TSBooleanKeyword";
        case "bigint":
          return "TSBigIntKeyword";
        case "never":
          return "TSNeverKeyword";
        case "number":
          return "TSNumberKeyword";
        case "object":
          return "TSObjectKeyword";
        case "string":
          return "TSStringKeyword";
        case "symbol":
          return "TSSymbolKeyword";
        case "undefined":
          return "TSUndefinedKeyword";
        case "unknown":
          return "TSUnknownKeyword";
        default:
          return void 0;
      }
    }
    function tsIsAccessModifier(modifier) {
      return modifier === "private" || modifier === "public" || modifier === "protected";
    }
    function tsIsVarianceAnnotations(modifier) {
      return modifier === "in" || modifier === "out";
    }
    var typescript = (superClass) => class TypeScriptParserMixin extends superClass {
      constructor(...args) {
        super(...args);
        this.tsParseInOutModifiers = this.tsParseModifiers.bind(this, {
          allowedModifiers: ["in", "out"],
          disallowedModifiers: ["const", "public", "private", "protected", "readonly", "declare", "abstract", "override"],
          errorTemplate: TSErrors.InvalidModifierOnTypeParameter
        });
        this.tsParseConstModifier = this.tsParseModifiers.bind(this, {
          allowedModifiers: ["const"],
          disallowedModifiers: ["in", "out"],
          errorTemplate: TSErrors.InvalidModifierOnTypeParameterPositions
        });
        this.tsParseInOutConstModifiers = this.tsParseModifiers.bind(this, {
          allowedModifiers: ["in", "out", "const"],
          disallowedModifiers: ["public", "private", "protected", "readonly", "declare", "abstract", "override"],
          errorTemplate: TSErrors.InvalidModifierOnTypeParameter
        });
      }
      getScopeHandler() {
        return TypeScriptScopeHandler;
      }
      tsIsIdentifier() {
        return tokenIsIdentifier(this.state.type);
      }
      tsTokenCanFollowModifier() {
        return this.match(0) || this.match(5) || this.match(55) || this.match(21) || this.match(139) || this.isLiteralPropertyName();
      }
      tsNextTokenOnSameLineAndCanFollowModifier() {
        this.next();
        if (this.hasPrecedingLineBreak()) {
          return false;
        }
        return this.tsTokenCanFollowModifier();
      }
      tsNextTokenCanFollowModifier() {
        if (this.match(106)) {
          this.next();
          return this.tsTokenCanFollowModifier();
        }
        return this.tsNextTokenOnSameLineAndCanFollowModifier();
      }
      tsParseModifier(allowedModifiers, stopOnStartOfClassStaticBlock, hasSeenStaticModifier) {
        if (!tokenIsIdentifier(this.state.type) && this.state.type !== 58 && this.state.type !== 75) {
          return void 0;
        }
        const modifier = this.state.value;
        if (allowedModifiers.includes(modifier)) {
          if (hasSeenStaticModifier && this.match(106)) {
            return void 0;
          }
          if (stopOnStartOfClassStaticBlock && this.tsIsStartOfStaticBlocks()) {
            return void 0;
          }
          if (this.tsTryParse(this.tsNextTokenCanFollowModifier.bind(this))) {
            return modifier;
          }
        }
        return void 0;
      }
      tsParseModifiers({
        allowedModifiers,
        disallowedModifiers,
        stopOnStartOfClassStaticBlock,
        errorTemplate = TSErrors.InvalidModifierOnTypeMember
      }, modified) {
        const enforceOrder = (loc, modifier, before, after) => {
          if (modifier === before && modified[after]) {
            this.raise(TSErrors.InvalidModifiersOrder, loc, {
              orderedModifiers: [before, after]
            });
          }
        };
        const incompatible = (loc, modifier, mod1, mod2) => {
          if (modified[mod1] && modifier === mod2 || modified[mod2] && modifier === mod1) {
            this.raise(TSErrors.IncompatibleModifiers, loc, {
              modifiers: [mod1, mod2]
            });
          }
        };
        for (; ; ) {
          const {
            startLoc
          } = this.state;
          const modifier = this.tsParseModifier(allowedModifiers.concat(disallowedModifiers != null ? disallowedModifiers : []), stopOnStartOfClassStaticBlock, modified.static);
          if (!modifier) break;
          if (tsIsAccessModifier(modifier)) {
            if (modified.accessibility) {
              this.raise(TSErrors.DuplicateAccessibilityModifier, startLoc, {
                modifier
              });
            } else {
              enforceOrder(startLoc, modifier, modifier, "override");
              enforceOrder(startLoc, modifier, modifier, "static");
              enforceOrder(startLoc, modifier, modifier, "readonly");
              modified.accessibility = modifier;
            }
          } else if (tsIsVarianceAnnotations(modifier)) {
            if (modified[modifier]) {
              this.raise(TSErrors.DuplicateModifier, startLoc, {
                modifier
              });
            }
            modified[modifier] = true;
            enforceOrder(startLoc, modifier, "in", "out");
          } else {
            if (hasOwnProperty.call(modified, modifier)) {
              this.raise(TSErrors.DuplicateModifier, startLoc, {
                modifier
              });
            } else {
              enforceOrder(startLoc, modifier, "static", "readonly");
              enforceOrder(startLoc, modifier, "static", "override");
              enforceOrder(startLoc, modifier, "override", "readonly");
              enforceOrder(startLoc, modifier, "abstract", "override");
              incompatible(startLoc, modifier, "declare", "override");
              incompatible(startLoc, modifier, "static", "abstract");
            }
            modified[modifier] = true;
          }
          if (disallowedModifiers != null && disallowedModifiers.includes(modifier)) {
            this.raise(errorTemplate, startLoc, {
              modifier
            });
          }
        }
      }
      tsIsListTerminator(kind) {
        switch (kind) {
          case "EnumMembers":
          case "TypeMembers":
            return this.match(8);
          case "HeritageClauseElement":
            return this.match(5);
          case "TupleElementTypes":
            return this.match(3);
          case "TypeParametersOrArguments":
            return this.match(48);
        }
      }
      tsParseList(kind, parseElement) {
        const result = [];
        while (!this.tsIsListTerminator(kind)) {
          result.push(parseElement());
        }
        return result;
      }
      tsParseDelimitedList(kind, parseElement, refTrailingCommaPos) {
        return nonNull(this.tsParseDelimitedListWorker(kind, parseElement, true, refTrailingCommaPos));
      }
      tsParseDelimitedListWorker(kind, parseElement, expectSuccess, refTrailingCommaPos) {
        const result = [];
        let trailingCommaPos = -1;
        for (; ; ) {
          if (this.tsIsListTerminator(kind)) {
            break;
          }
          trailingCommaPos = -1;
          const element = parseElement();
          if (element == null) {
            return void 0;
          }
          result.push(element);
          if (this.eat(12)) {
            trailingCommaPos = this.state.lastTokStartLoc.index;
            continue;
          }
          if (this.tsIsListTerminator(kind)) {
            break;
          }
          if (expectSuccess) {
            this.expect(12);
          }
          return void 0;
        }
        if (refTrailingCommaPos) {
          refTrailingCommaPos.value = trailingCommaPos;
        }
        return result;
      }
      tsParseBracketedList(kind, parseElement, bracket, skipFirstToken, refTrailingCommaPos) {
        if (!skipFirstToken) {
          if (bracket) {
            this.expect(0);
          } else {
            this.expect(47);
          }
        }
        const result = this.tsParseDelimitedList(kind, parseElement, refTrailingCommaPos);
        if (bracket) {
          this.expect(3);
        } else {
          this.expect(48);
        }
        return result;
      }
      tsParseImportType() {
        const node = this.startNode();
        this.expect(83);
        this.expect(10);
        if (!this.match(134)) {
          this.raise(TSErrors.UnsupportedImportTypeArgument, this.state.startLoc);
          node.argument = super.parseExprAtom();
        } else {
          node.argument = this.parseStringLiteral(this.state.value);
        }
        if (this.eat(12)) {
          node.options = this.tsParseImportTypeOptions();
        } else {
          node.options = null;
        }
        this.expect(11);
        if (this.eat(16)) {
          node.qualifier = this.tsParseEntityName(1 | 2);
        }
        if (this.match(47)) {
          node.typeParameters = this.tsParseTypeArguments();
        }
        return this.finishNode(node, "TSImportType");
      }
      tsParseImportTypeOptions() {
        const node = this.startNode();
        this.expect(5);
        const withProperty = this.startNode();
        if (this.isContextual(76)) {
          withProperty.method = false;
          withProperty.key = this.parseIdentifier(true);
          withProperty.computed = false;
          withProperty.shorthand = false;
        } else {
          this.unexpected(null, 76);
        }
        this.expect(14);
        withProperty.value = this.tsParseImportTypeWithPropertyValue();
        node.properties = [this.finishObjectProperty(withProperty)];
        this.eat(12);
        this.expect(8);
        return this.finishNode(node, "ObjectExpression");
      }
      tsParseImportTypeWithPropertyValue() {
        const node = this.startNode();
        const properties = [];
        this.expect(5);
        while (!this.match(8)) {
          const type = this.state.type;
          if (tokenIsIdentifier(type) || type === 134) {
            properties.push(super.parsePropertyDefinition(null));
          } else {
            this.unexpected();
          }
          this.eat(12);
        }
        node.properties = properties;
        this.next();
        return this.finishNode(node, "ObjectExpression");
      }
      tsParseEntityName(flags) {
        let entity;
        if (flags & 1 && this.match(78)) {
          if (flags & 2) {
            entity = this.parseIdentifier(true);
          } else {
            const node = this.startNode();
            this.next();
            entity = this.finishNode(node, "ThisExpression");
          }
        } else {
          entity = this.parseIdentifier(!!(flags & 1));
        }
        while (this.eat(16)) {
          const node = this.startNodeAtNode(entity);
          node.left = entity;
          node.right = this.parseIdentifier(!!(flags & 1));
          entity = this.finishNode(node, "TSQualifiedName");
        }
        return entity;
      }
      tsParseTypeReference() {
        const node = this.startNode();
        node.typeName = this.tsParseEntityName(1);
        if (!this.hasPrecedingLineBreak() && this.match(47)) {
          node.typeParameters = this.tsParseTypeArguments();
        }
        return this.finishNode(node, "TSTypeReference");
      }
      tsParseThisTypePredicate(lhs) {
        this.next();
        const node = this.startNodeAtNode(lhs);
        node.parameterName = lhs;
        node.typeAnnotation = this.tsParseTypeAnnotation(false);
        node.asserts = false;
        return this.finishNode(node, "TSTypePredicate");
      }
      tsParseThisTypeNode() {
        const node = this.startNode();
        this.next();
        return this.finishNode(node, "TSThisType");
      }
      tsParseTypeQuery() {
        const node = this.startNode();
        this.expect(87);
        if (this.match(83)) {
          node.exprName = this.tsParseImportType();
        } else {
          node.exprName = this.tsParseEntityName(1 | 2);
        }
        if (!this.hasPrecedingLineBreak() && this.match(47)) {
          node.typeParameters = this.tsParseTypeArguments();
        }
        return this.finishNode(node, "TSTypeQuery");
      }
      tsParseTypeParameter(parseModifiers) {
        const node = this.startNode();
        parseModifiers(node);
        node.name = this.tsParseTypeParameterName();
        node.constraint = this.tsEatThenParseType(81);
        node.default = this.tsEatThenParseType(29);
        return this.finishNode(node, "TSTypeParameter");
      }
      tsTryParseTypeParameters(parseModifiers) {
        if (this.match(47)) {
          return this.tsParseTypeParameters(parseModifiers);
        }
      }
      tsParseTypeParameters(parseModifiers) {
        const node = this.startNode();
        if (this.match(47) || this.match(143)) {
          this.next();
        } else {
          this.unexpected();
        }
        const refTrailingCommaPos = {
          value: -1
        };
        node.params = this.tsParseBracketedList("TypeParametersOrArguments", this.tsParseTypeParameter.bind(this, parseModifiers), false, true, refTrailingCommaPos);
        if (node.params.length === 0) {
          this.raise(TSErrors.EmptyTypeParameters, node);
        }
        if (refTrailingCommaPos.value !== -1) {
          this.addExtra(node, "trailingComma", refTrailingCommaPos.value);
        }
        return this.finishNode(node, "TSTypeParameterDeclaration");
      }
      tsFillSignature(returnToken, signature) {
        const returnTokenRequired = returnToken === 19;
        const paramsKey = "parameters";
        const returnTypeKey = "typeAnnotation";
        signature.typeParameters = this.tsTryParseTypeParameters(this.tsParseConstModifier);
        this.expect(10);
        signature[paramsKey] = this.tsParseBindingListForSignature();
        if (returnTokenRequired) {
          signature[returnTypeKey] = this.tsParseTypeOrTypePredicateAnnotation(returnToken);
        } else if (this.match(returnToken)) {
          signature[returnTypeKey] = this.tsParseTypeOrTypePredicateAnnotation(returnToken);
        }
      }
      tsParseBindingListForSignature() {
        const list = super.parseBindingList(11, 41, 2);
        for (const pattern of list) {
          const {
            type
          } = pattern;
          if (type === "AssignmentPattern" || type === "TSParameterProperty") {
            this.raise(TSErrors.UnsupportedSignatureParameterKind, pattern, {
              type
            });
          }
        }
        return list;
      }
      tsParseTypeMemberSemicolon() {
        if (!this.eat(12) && !this.isLineTerminator()) {
          this.expect(13);
        }
      }
      tsParseSignatureMember(kind, node) {
        this.tsFillSignature(14, node);
        this.tsParseTypeMemberSemicolon();
        return this.finishNode(node, kind);
      }
      tsIsUnambiguouslyIndexSignature() {
        this.next();
        if (tokenIsIdentifier(this.state.type)) {
          this.next();
          return this.match(14);
        }
        return false;
      }
      tsTryParseIndexSignature(node) {
        if (!(this.match(0) && this.tsLookAhead(this.tsIsUnambiguouslyIndexSignature.bind(this)))) {
          return;
        }
        this.expect(0);
        const id = this.parseIdentifier();
        id.typeAnnotation = this.tsParseTypeAnnotation();
        this.resetEndLocation(id);
        this.expect(3);
        node.parameters = [id];
        const type = this.tsTryParseTypeAnnotation();
        if (type) node.typeAnnotation = type;
        this.tsParseTypeMemberSemicolon();
        return this.finishNode(node, "TSIndexSignature");
      }
      tsParsePropertyOrMethodSignature(node, readonly) {
        if (this.eat(17)) node.optional = true;
        if (this.match(10) || this.match(47)) {
          if (readonly) {
            this.raise(TSErrors.ReadonlyForMethodSignature, node);
          }
          const method = node;
          if (method.kind && this.match(47)) {
            this.raise(TSErrors.AccessorCannotHaveTypeParameters, this.state.curPosition());
          }
          this.tsFillSignature(14, method);
          this.tsParseTypeMemberSemicolon();
          const paramsKey = "parameters";
          const returnTypeKey = "typeAnnotation";
          if (method.kind === "get") {
            if (method[paramsKey].length > 0) {
              this.raise(Errors.BadGetterArity, this.state.curPosition());
              if (this.isThisParam(method[paramsKey][0])) {
                this.raise(TSErrors.AccessorCannotDeclareThisParameter, this.state.curPosition());
              }
            }
          } else if (method.kind === "set") {
            if (method[paramsKey].length !== 1) {
              this.raise(Errors.BadSetterArity, this.state.curPosition());
            } else {
              const firstParameter = method[paramsKey][0];
              if (this.isThisParam(firstParameter)) {
                this.raise(TSErrors.AccessorCannotDeclareThisParameter, this.state.curPosition());
              }
              if (firstParameter.type === "Identifier" && firstParameter.optional) {
                this.raise(TSErrors.SetAccessorCannotHaveOptionalParameter, this.state.curPosition());
              }
              if (firstParameter.type === "RestElement") {
                this.raise(TSErrors.SetAccessorCannotHaveRestParameter, this.state.curPosition());
              }
            }
            if (method[returnTypeKey]) {
              this.raise(TSErrors.SetAccessorCannotHaveReturnType, method[returnTypeKey]);
            }
          } else {
            method.kind = "method";
          }
          return this.finishNode(method, "TSMethodSignature");
        } else {
          const property = node;
          if (readonly) property.readonly = true;
          const type = this.tsTryParseTypeAnnotation();
          if (type) property.typeAnnotation = type;
          this.tsParseTypeMemberSemicolon();
          return this.finishNode(property, "TSPropertySignature");
        }
      }
      tsParseTypeMember() {
        const node = this.startNode();
        if (this.match(10) || this.match(47)) {
          return this.tsParseSignatureMember("TSCallSignatureDeclaration", node);
        }
        if (this.match(77)) {
          const id = this.startNode();
          this.next();
          if (this.match(10) || this.match(47)) {
            return this.tsParseSignatureMember("TSConstructSignatureDeclaration", node);
          } else {
            node.key = this.createIdentifier(id, "new");
            return this.tsParsePropertyOrMethodSignature(node, false);
          }
        }
        this.tsParseModifiers({
          allowedModifiers: ["readonly"],
          disallowedModifiers: ["declare", "abstract", "private", "protected", "public", "static", "override"]
        }, node);
        const idx = this.tsTryParseIndexSignature(node);
        if (idx) {
          return idx;
        }
        super.parsePropertyName(node);
        if (!node.computed && node.key.type === "Identifier" && (node.key.name === "get" || node.key.name === "set") && this.tsTokenCanFollowModifier()) {
          node.kind = node.key.name;
          super.parsePropertyName(node);
          if (!this.match(10) && !this.match(47)) {
            this.unexpected(null, 10);
          }
        }
        return this.tsParsePropertyOrMethodSignature(node, !!node.readonly);
      }
      tsParseTypeLiteral() {
        const node = this.startNode();
        node.members = this.tsParseObjectTypeMembers();
        return this.finishNode(node, "TSTypeLiteral");
      }
      tsParseObjectTypeMembers() {
        this.expect(5);
        const members = this.tsParseList("TypeMembers", this.tsParseTypeMember.bind(this));
        this.expect(8);
        return members;
      }
      tsIsStartOfMappedType() {
        this.next();
        if (this.eat(53)) {
          return this.isContextual(122);
        }
        if (this.isContextual(122)) {
          this.next();
        }
        if (!this.match(0)) {
          return false;
        }
        this.next();
        if (!this.tsIsIdentifier()) {
          return false;
        }
        this.next();
        return this.match(58);
      }
      tsParseMappedType() {
        const node = this.startNode();
        this.expect(5);
        if (this.match(53)) {
          node.readonly = this.state.value;
          this.next();
          this.expectContextual(122);
        } else if (this.eatContextual(122)) {
          node.readonly = true;
        }
        this.expect(0);
        const typeParameter = this.startNode();
        typeParameter.name = this.tsParseTypeParameterName();
        typeParameter.constraint = this.tsExpectThenParseType(58);
        node.typeParameter = this.finishNode(typeParameter, "TSTypeParameter");
        node.nameType = this.eatContextual(93) ? this.tsParseType() : null;
        this.expect(3);
        if (this.match(53)) {
          node.optional = this.state.value;
          this.next();
          this.expect(17);
        } else if (this.eat(17)) {
          node.optional = true;
        }
        node.typeAnnotation = this.tsTryParseType();
        this.semicolon();
        this.expect(8);
        return this.finishNode(node, "TSMappedType");
      }
      tsParseTupleType() {
        const node = this.startNode();
        node.elementTypes = this.tsParseBracketedList("TupleElementTypes", this.tsParseTupleElementType.bind(this), true, false);
        let seenOptionalElement = false;
        node.elementTypes.forEach((elementNode) => {
          const {
            type
          } = elementNode;
          if (seenOptionalElement && type !== "TSRestType" && type !== "TSOptionalType" && !(type === "TSNamedTupleMember" && elementNode.optional)) {
            this.raise(TSErrors.OptionalTypeBeforeRequired, elementNode);
          }
          seenOptionalElement || (seenOptionalElement = type === "TSNamedTupleMember" && elementNode.optional || type === "TSOptionalType");
        });
        return this.finishNode(node, "TSTupleType");
      }
      tsParseTupleElementType() {
        const restStartLoc = this.state.startLoc;
        const rest = this.eat(21);
        const {
          startLoc
        } = this.state;
        let labeled;
        let label;
        let optional;
        let type;
        const isWord = tokenIsKeywordOrIdentifier(this.state.type);
        const chAfterWord = isWord ? this.lookaheadCharCode() : null;
        if (chAfterWord === 58) {
          labeled = true;
          optional = false;
          label = this.parseIdentifier(true);
          this.expect(14);
          type = this.tsParseType();
        } else if (chAfterWord === 63) {
          optional = true;
          const wordName = this.state.value;
          const typeOrLabel = this.tsParseNonArrayType();
          if (this.lookaheadCharCode() === 58) {
            labeled = true;
            label = this.createIdentifier(this.startNodeAt(startLoc), wordName);
            this.expect(17);
            this.expect(14);
            type = this.tsParseType();
          } else {
            labeled = false;
            type = typeOrLabel;
            this.expect(17);
          }
        } else {
          type = this.tsParseType();
          optional = this.eat(17);
          labeled = this.eat(14);
        }
        if (labeled) {
          let labeledNode;
          if (label) {
            labeledNode = this.startNodeAt(startLoc);
            labeledNode.optional = optional;
            labeledNode.label = label;
            labeledNode.elementType = type;
            if (this.eat(17)) {
              labeledNode.optional = true;
              this.raise(TSErrors.TupleOptionalAfterType, this.state.lastTokStartLoc);
            }
          } else {
            labeledNode = this.startNodeAt(startLoc);
            labeledNode.optional = optional;
            this.raise(TSErrors.InvalidTupleMemberLabel, type);
            labeledNode.label = type;
            labeledNode.elementType = this.tsParseType();
          }
          type = this.finishNode(labeledNode, "TSNamedTupleMember");
        } else if (optional) {
          const optionalTypeNode = this.startNodeAt(startLoc);
          optionalTypeNode.typeAnnotation = type;
          type = this.finishNode(optionalTypeNode, "TSOptionalType");
        }
        if (rest) {
          const restNode = this.startNodeAt(restStartLoc);
          restNode.typeAnnotation = type;
          type = this.finishNode(restNode, "TSRestType");
        }
        return type;
      }
      tsParseParenthesizedType() {
        const node = this.startNode();
        this.expect(10);
        node.typeAnnotation = this.tsParseType();
        this.expect(11);
        return this.finishNode(node, "TSParenthesizedType");
      }
      tsParseFunctionOrConstructorType(type, abstract) {
        const node = this.startNode();
        if (type === "TSConstructorType") {
          node.abstract = !!abstract;
          if (abstract) this.next();
          this.next();
        }
        this.tsInAllowConditionalTypesContext(() => this.tsFillSignature(19, node));
        return this.finishNode(node, type);
      }
      tsParseLiteralTypeNode() {
        const node = this.startNode();
        switch (this.state.type) {
          case 135:
          case 136:
          case 134:
          case 85:
          case 86:
            node.literal = super.parseExprAtom();
            break;
          default:
            this.unexpected();
        }
        return this.finishNode(node, "TSLiteralType");
      }
      tsParseTemplateLiteralType() {
        const node = this.startNode();
        node.literal = super.parseTemplate(false);
        return this.finishNode(node, "TSLiteralType");
      }
      parseTemplateSubstitution() {
        if (this.state.inType) return this.tsParseType();
        return super.parseTemplateSubstitution();
      }
      tsParseThisTypeOrThisTypePredicate() {
        const thisKeyword = this.tsParseThisTypeNode();
        if (this.isContextual(116) && !this.hasPrecedingLineBreak()) {
          return this.tsParseThisTypePredicate(thisKeyword);
        } else {
          return thisKeyword;
        }
      }
      tsParseNonArrayType() {
        switch (this.state.type) {
          case 134:
          case 135:
          case 136:
          case 85:
          case 86:
            return this.tsParseLiteralTypeNode();
          case 53:
            if (this.state.value === "-") {
              const node = this.startNode();
              const nextToken = this.lookahead();
              if (nextToken.type !== 135 && nextToken.type !== 136) {
                this.unexpected();
              }
              node.literal = this.parseMaybeUnary();
              return this.finishNode(node, "TSLiteralType");
            }
            break;
          case 78:
            return this.tsParseThisTypeOrThisTypePredicate();
          case 87:
            return this.tsParseTypeQuery();
          case 83:
            return this.tsParseImportType();
          case 5:
            return this.tsLookAhead(this.tsIsStartOfMappedType.bind(this)) ? this.tsParseMappedType() : this.tsParseTypeLiteral();
          case 0:
            return this.tsParseTupleType();
          case 10:
            return this.tsParseParenthesizedType();
          case 25:
          case 24:
            return this.tsParseTemplateLiteralType();
          default: {
            const {
              type
            } = this.state;
            if (tokenIsIdentifier(type) || type === 88 || type === 84) {
              const nodeType = type === 88 ? "TSVoidKeyword" : type === 84 ? "TSNullKeyword" : keywordTypeFromName(this.state.value);
              if (nodeType !== void 0 && this.lookaheadCharCode() !== 46) {
                const node = this.startNode();
                this.next();
                return this.finishNode(node, nodeType);
              }
              return this.tsParseTypeReference();
            }
          }
        }
        throw this.unexpected();
      }
      tsParseArrayTypeOrHigher() {
        const {
          startLoc
        } = this.state;
        let type = this.tsParseNonArrayType();
        while (!this.hasPrecedingLineBreak() && this.eat(0)) {
          if (this.match(3)) {
            const node = this.startNodeAt(startLoc);
            node.elementType = type;
            this.expect(3);
            type = this.finishNode(node, "TSArrayType");
          } else {
            const node = this.startNodeAt(startLoc);
            node.objectType = type;
            node.indexType = this.tsParseType();
            this.expect(3);
            type = this.finishNode(node, "TSIndexedAccessType");
          }
        }
        return type;
      }
      tsParseTypeOperator() {
        const node = this.startNode();
        const operator = this.state.value;
        this.next();
        node.operator = operator;
        node.typeAnnotation = this.tsParseTypeOperatorOrHigher();
        if (operator === "readonly") {
          this.tsCheckTypeAnnotationForReadOnly(node);
        }
        return this.finishNode(node, "TSTypeOperator");
      }
      tsCheckTypeAnnotationForReadOnly(node) {
        switch (node.typeAnnotation.type) {
          case "TSTupleType":
          case "TSArrayType":
            return;
          default:
            this.raise(TSErrors.UnexpectedReadonly, node);
        }
      }
      tsParseInferType() {
        const node = this.startNode();
        this.expectContextual(115);
        const typeParameter = this.startNode();
        typeParameter.name = this.tsParseTypeParameterName();
        typeParameter.constraint = this.tsTryParse(() => this.tsParseConstraintForInferType());
        node.typeParameter = this.finishNode(typeParameter, "TSTypeParameter");
        return this.finishNode(node, "TSInferType");
      }
      tsParseConstraintForInferType() {
        if (this.eat(81)) {
          const constraint = this.tsInDisallowConditionalTypesContext(() => this.tsParseType());
          if (this.state.inDisallowConditionalTypesContext || !this.match(17)) {
            return constraint;
          }
        }
      }
      tsParseTypeOperatorOrHigher() {
        const isTypeOperator = tokenIsTSTypeOperator(this.state.type) && !this.state.containsEsc;
        return isTypeOperator ? this.tsParseTypeOperator() : this.isContextual(115) ? this.tsParseInferType() : this.tsInAllowConditionalTypesContext(() => this.tsParseArrayTypeOrHigher());
      }
      tsParseUnionOrIntersectionType(kind, parseConstituentType, operator) {
        const node = this.startNode();
        const hasLeadingOperator = this.eat(operator);
        const types2 = [];
        do {
          types2.push(parseConstituentType());
        } while (this.eat(operator));
        if (types2.length === 1 && !hasLeadingOperator) {
          return types2[0];
        }
        node.types = types2;
        return this.finishNode(node, kind);
      }
      tsParseIntersectionTypeOrHigher() {
        return this.tsParseUnionOrIntersectionType("TSIntersectionType", this.tsParseTypeOperatorOrHigher.bind(this), 45);
      }
      tsParseUnionTypeOrHigher() {
        return this.tsParseUnionOrIntersectionType("TSUnionType", this.tsParseIntersectionTypeOrHigher.bind(this), 43);
      }
      tsIsStartOfFunctionType() {
        if (this.match(47)) {
          return true;
        }
        return this.match(10) && this.tsLookAhead(this.tsIsUnambiguouslyStartOfFunctionType.bind(this));
      }
      tsSkipParameterStart() {
        if (tokenIsIdentifier(this.state.type) || this.match(78)) {
          this.next();
          return true;
        }
        if (this.match(5)) {
          const {
            errors
          } = this.state;
          const previousErrorCount = errors.length;
          try {
            this.parseObjectLike(8, true);
            return errors.length === previousErrorCount;
          } catch (_unused) {
            return false;
          }
        }
        if (this.match(0)) {
          this.next();
          const {
            errors
          } = this.state;
          const previousErrorCount = errors.length;
          try {
            super.parseBindingList(3, 93, 1);
            return errors.length === previousErrorCount;
          } catch (_unused2) {
            return false;
          }
        }
        return false;
      }
      tsIsUnambiguouslyStartOfFunctionType() {
        this.next();
        if (this.match(11) || this.match(21)) {
          return true;
        }
        if (this.tsSkipParameterStart()) {
          if (this.match(14) || this.match(12) || this.match(17) || this.match(29)) {
            return true;
          }
          if (this.match(11)) {
            this.next();
            if (this.match(19)) {
              return true;
            }
          }
        }
        return false;
      }
      tsParseTypeOrTypePredicateAnnotation(returnToken) {
        return this.tsInType(() => {
          const t = this.startNode();
          this.expect(returnToken);
          const node = this.startNode();
          const asserts = !!this.tsTryParse(this.tsParseTypePredicateAsserts.bind(this));
          if (asserts && this.match(78)) {
            let thisTypePredicate = this.tsParseThisTypeOrThisTypePredicate();
            if (thisTypePredicate.type === "TSThisType") {
              node.parameterName = thisTypePredicate;
              node.asserts = true;
              node.typeAnnotation = null;
              thisTypePredicate = this.finishNode(node, "TSTypePredicate");
            } else {
              this.resetStartLocationFromNode(thisTypePredicate, node);
              thisTypePredicate.asserts = true;
            }
            t.typeAnnotation = thisTypePredicate;
            return this.finishNode(t, "TSTypeAnnotation");
          }
          const typePredicateVariable = this.tsIsIdentifier() && this.tsTryParse(this.tsParseTypePredicatePrefix.bind(this));
          if (!typePredicateVariable) {
            if (!asserts) {
              return this.tsParseTypeAnnotation(false, t);
            }
            node.parameterName = this.parseIdentifier();
            node.asserts = asserts;
            node.typeAnnotation = null;
            t.typeAnnotation = this.finishNode(node, "TSTypePredicate");
            return this.finishNode(t, "TSTypeAnnotation");
          }
          const type = this.tsParseTypeAnnotation(false);
          node.parameterName = typePredicateVariable;
          node.typeAnnotation = type;
          node.asserts = asserts;
          t.typeAnnotation = this.finishNode(node, "TSTypePredicate");
          return this.finishNode(t, "TSTypeAnnotation");
        });
      }
      tsTryParseTypeOrTypePredicateAnnotation() {
        if (this.match(14)) {
          return this.tsParseTypeOrTypePredicateAnnotation(14);
        }
      }
      tsTryParseTypeAnnotation() {
        if (this.match(14)) {
          return this.tsParseTypeAnnotation();
        }
      }
      tsTryParseType() {
        return this.tsEatThenParseType(14);
      }
      tsParseTypePredicatePrefix() {
        const id = this.parseIdentifier();
        if (this.isContextual(116) && !this.hasPrecedingLineBreak()) {
          this.next();
          return id;
        }
      }
      tsParseTypePredicateAsserts() {
        if (this.state.type !== 109) {
          return false;
        }
        const containsEsc = this.state.containsEsc;
        this.next();
        if (!tokenIsIdentifier(this.state.type) && !this.match(78)) {
          return false;
        }
        if (containsEsc) {
          this.raise(Errors.InvalidEscapedReservedWord, this.state.lastTokStartLoc, {
            reservedWord: "asserts"
          });
        }
        return true;
      }
      tsParseTypeAnnotation(eatColon = true, t = this.startNode()) {
        this.tsInType(() => {
          if (eatColon) this.expect(14);
          t.typeAnnotation = this.tsParseType();
        });
        return this.finishNode(t, "TSTypeAnnotation");
      }
      tsParseType() {
        assert(this.state.inType);
        const type = this.tsParseNonConditionalType();
        if (this.state.inDisallowConditionalTypesContext || this.hasPrecedingLineBreak() || !this.eat(81)) {
          return type;
        }
        const node = this.startNodeAtNode(type);
        node.checkType = type;
        node.extendsType = this.tsInDisallowConditionalTypesContext(() => this.tsParseNonConditionalType());
        this.expect(17);
        node.trueType = this.tsInAllowConditionalTypesContext(() => this.tsParseType());
        this.expect(14);
        node.falseType = this.tsInAllowConditionalTypesContext(() => this.tsParseType());
        return this.finishNode(node, "TSConditionalType");
      }
      isAbstractConstructorSignature() {
        return this.isContextual(124) && this.isLookaheadContextual("new");
      }
      tsParseNonConditionalType() {
        if (this.tsIsStartOfFunctionType()) {
          return this.tsParseFunctionOrConstructorType("TSFunctionType");
        }
        if (this.match(77)) {
          return this.tsParseFunctionOrConstructorType("TSConstructorType");
        } else if (this.isAbstractConstructorSignature()) {
          return this.tsParseFunctionOrConstructorType("TSConstructorType", true);
        }
        return this.tsParseUnionTypeOrHigher();
      }
      tsParseTypeAssertion() {
        if (this.getPluginOption("typescript", "disallowAmbiguousJSXLike")) {
          this.raise(TSErrors.ReservedTypeAssertion, this.state.startLoc);
        }
        const node = this.startNode();
        node.typeAnnotation = this.tsInType(() => {
          this.next();
          return this.match(75) ? this.tsParseTypeReference() : this.tsParseType();
        });
        this.expect(48);
        node.expression = this.parseMaybeUnary();
        return this.finishNode(node, "TSTypeAssertion");
      }
      tsParseHeritageClause(token) {
        const originalStartLoc = this.state.startLoc;
        const delimitedList = this.tsParseDelimitedList("HeritageClauseElement", () => {
          const node = this.startNode();
          node.expression = this.tsParseEntityName(1 | 2);
          if (this.match(47)) {
            node.typeParameters = this.tsParseTypeArguments();
          }
          return this.finishNode(node, "TSExpressionWithTypeArguments");
        });
        if (!delimitedList.length) {
          this.raise(TSErrors.EmptyHeritageClauseType, originalStartLoc, {
            token
          });
        }
        return delimitedList;
      }
      tsParseInterfaceDeclaration(node, properties = {}) {
        if (this.hasFollowingLineBreak()) return null;
        this.expectContextual(129);
        if (properties.declare) node.declare = true;
        if (tokenIsIdentifier(this.state.type)) {
          node.id = this.parseIdentifier();
          this.checkIdentifier(node.id, 130);
        } else {
          node.id = null;
          this.raise(TSErrors.MissingInterfaceName, this.state.startLoc);
        }
        node.typeParameters = this.tsTryParseTypeParameters(this.tsParseInOutConstModifiers);
        if (this.eat(81)) {
          node.extends = this.tsParseHeritageClause("extends");
        }
        const body = this.startNode();
        body.body = this.tsInType(this.tsParseObjectTypeMembers.bind(this));
        node.body = this.finishNode(body, "TSInterfaceBody");
        return this.finishNode(node, "TSInterfaceDeclaration");
      }
      tsParseTypeAliasDeclaration(node) {
        node.id = this.parseIdentifier();
        this.checkIdentifier(node.id, 2);
        node.typeAnnotation = this.tsInType(() => {
          node.typeParameters = this.tsTryParseTypeParameters(this.tsParseInOutModifiers);
          this.expect(29);
          if (this.isContextual(114) && this.lookaheadCharCode() !== 46) {
            const node2 = this.startNode();
            this.next();
            return this.finishNode(node2, "TSIntrinsicKeyword");
          }
          return this.tsParseType();
        });
        this.semicolon();
        return this.finishNode(node, "TSTypeAliasDeclaration");
      }
      tsInTopLevelContext(cb) {
        if (this.curContext() !== types.brace) {
          const oldContext = this.state.context;
          this.state.context = [oldContext[0]];
          try {
            return cb();
          } finally {
            this.state.context = oldContext;
          }
        } else {
          return cb();
        }
      }
      tsInType(cb) {
        const oldInType = this.state.inType;
        this.state.inType = true;
        try {
          return cb();
        } finally {
          this.state.inType = oldInType;
        }
      }
      tsInDisallowConditionalTypesContext(cb) {
        const oldInDisallowConditionalTypesContext = this.state.inDisallowConditionalTypesContext;
        this.state.inDisallowConditionalTypesContext = true;
        try {
          return cb();
        } finally {
          this.state.inDisallowConditionalTypesContext = oldInDisallowConditionalTypesContext;
        }
      }
      tsInAllowConditionalTypesContext(cb) {
        const oldInDisallowConditionalTypesContext = this.state.inDisallowConditionalTypesContext;
        this.state.inDisallowConditionalTypesContext = false;
        try {
          return cb();
        } finally {
          this.state.inDisallowConditionalTypesContext = oldInDisallowConditionalTypesContext;
        }
      }
      tsEatThenParseType(token) {
        if (this.match(token)) {
          return this.tsNextThenParseType();
        }
      }
      tsExpectThenParseType(token) {
        return this.tsInType(() => {
          this.expect(token);
          return this.tsParseType();
        });
      }
      tsNextThenParseType() {
        return this.tsInType(() => {
          this.next();
          return this.tsParseType();
        });
      }
      tsParseEnumMember() {
        const node = this.startNode();
        node.id = this.match(134) ? super.parseStringLiteral(this.state.value) : this.parseIdentifier(true);
        if (this.eat(29)) {
          node.initializer = super.parseMaybeAssignAllowIn();
        }
        return this.finishNode(node, "TSEnumMember");
      }
      tsParseEnumDeclaration(node, properties = {}) {
        if (properties.const) node.const = true;
        if (properties.declare) node.declare = true;
        this.expectContextual(126);
        node.id = this.parseIdentifier();
        this.checkIdentifier(node.id, node.const ? 8971 : 8459);
        this.expect(5);
        node.members = this.tsParseDelimitedList("EnumMembers", this.tsParseEnumMember.bind(this));
        this.expect(8);
        return this.finishNode(node, "TSEnumDeclaration");
      }
      tsParseEnumBody() {
        const node = this.startNode();
        this.expect(5);
        node.members = this.tsParseDelimitedList("EnumMembers", this.tsParseEnumMember.bind(this));
        this.expect(8);
        return this.finishNode(node, "TSEnumBody");
      }
      tsParseModuleBlock() {
        const node = this.startNode();
        this.scope.enter(0);
        this.expect(5);
        super.parseBlockOrModuleBlockBody(node.body = [], void 0, true, 8);
        this.scope.exit();
        return this.finishNode(node, "TSModuleBlock");
      }
      tsParseModuleOrNamespaceDeclaration(node, nested = false) {
        node.id = this.parseIdentifier();
        if (!nested) {
          this.checkIdentifier(node.id, 1024);
        }
        if (this.eat(16)) {
          const inner = this.startNode();
          this.tsParseModuleOrNamespaceDeclaration(inner, true);
          node.body = inner;
        } else {
          this.scope.enter(1024);
          this.prodParam.enter(0);
          node.body = this.tsParseModuleBlock();
          this.prodParam.exit();
          this.scope.exit();
        }
        return this.finishNode(node, "TSModuleDeclaration");
      }
      tsParseAmbientExternalModuleDeclaration(node) {
        if (this.isContextual(112)) {
          node.kind = "global";
          node.global = true;
          node.id = this.parseIdentifier();
        } else if (this.match(134)) {
          node.kind = "module";
          node.id = super.parseStringLiteral(this.state.value);
        } else {
          this.unexpected();
        }
        if (this.match(5)) {
          this.scope.enter(1024);
          this.prodParam.enter(0);
          node.body = this.tsParseModuleBlock();
          this.prodParam.exit();
          this.scope.exit();
        } else {
          this.semicolon();
        }
        return this.finishNode(node, "TSModuleDeclaration");
      }
      tsParseImportEqualsDeclaration(node, maybeDefaultIdentifier, isExport) {
        node.isExport = isExport || false;
        node.id = maybeDefaultIdentifier || this.parseIdentifier();
        this.checkIdentifier(node.id, 4096);
        this.expect(29);
        const moduleReference = this.tsParseModuleReference();
        if (node.importKind === "type" && moduleReference.type !== "TSExternalModuleReference") {
          this.raise(TSErrors.ImportAliasHasImportType, moduleReference);
        }
        node.moduleReference = moduleReference;
        this.semicolon();
        return this.finishNode(node, "TSImportEqualsDeclaration");
      }
      tsIsExternalModuleReference() {
        return this.isContextual(119) && this.lookaheadCharCode() === 40;
      }
      tsParseModuleReference() {
        return this.tsIsExternalModuleReference() ? this.tsParseExternalModuleReference() : this.tsParseEntityName(0);
      }
      tsParseExternalModuleReference() {
        const node = this.startNode();
        this.expectContextual(119);
        this.expect(10);
        if (!this.match(134)) {
          this.unexpected();
        }
        node.expression = super.parseExprAtom();
        this.expect(11);
        this.sawUnambiguousESM = true;
        return this.finishNode(node, "TSExternalModuleReference");
      }
      tsLookAhead(f) {
        const state = this.state.clone();
        const res = f();
        this.state = state;
        return res;
      }
      tsTryParseAndCatch(f) {
        const result = this.tryParse((abort) => f() || abort());
        if (result.aborted || !result.node) return;
        if (result.error) this.state = result.failState;
        return result.node;
      }
      tsTryParse(f) {
        const state = this.state.clone();
        const result = f();
        if (result !== void 0 && result !== false) {
          return result;
        }
        this.state = state;
      }
      tsTryParseDeclare(node) {
        if (this.isLineTerminator()) {
          return;
        }
        const startType = this.state.type;
        return this.tsInAmbientContext(() => {
          switch (startType) {
            case 68:
              node.declare = true;
              return super.parseFunctionStatement(node, false, false);
            case 80:
              node.declare = true;
              return this.parseClass(node, true, false);
            case 126:
              return this.tsParseEnumDeclaration(node, {
                declare: true
              });
            case 112:
              return this.tsParseAmbientExternalModuleDeclaration(node);
            case 100:
              if (this.state.containsEsc) {
                return;
              }
            case 75:
            case 74:
              if (!this.match(75) || !this.isLookaheadContextual("enum")) {
                node.declare = true;
                return this.parseVarStatement(node, this.state.value, true);
              }
              this.expect(75);
              return this.tsParseEnumDeclaration(node, {
                const: true,
                declare: true
              });
            case 107:
              if (this.isUsing()) {
                this.raise(TSErrors.InvalidModifierOnUsingDeclaration, this.state.startLoc, "declare");
                node.declare = true;
                return this.parseVarStatement(node, "using", true);
              }
              break;
            case 96:
              if (this.isAwaitUsing()) {
                this.raise(TSErrors.InvalidModifierOnAwaitUsingDeclaration, this.state.startLoc, "declare");
                node.declare = true;
                this.next();
                return this.parseVarStatement(node, "await using", true);
              }
              break;
            case 129: {
              const result = this.tsParseInterfaceDeclaration(node, {
                declare: true
              });
              if (result) return result;
            }
            default:
              if (tokenIsIdentifier(startType)) {
                return this.tsParseDeclaration(node, this.state.type, true, null);
              }
          }
        });
      }
      tsTryParseExportDeclaration() {
        return this.tsParseDeclaration(this.startNode(), this.state.type, true, null);
      }
      tsParseDeclaration(node, type, next, decorators) {
        switch (type) {
          case 124:
            if (this.tsCheckLineTerminator(next) && (this.match(80) || tokenIsIdentifier(this.state.type))) {
              return this.tsParseAbstractDeclaration(node, decorators);
            }
            break;
          case 127:
            if (this.tsCheckLineTerminator(next)) {
              if (this.match(134)) {
                return this.tsParseAmbientExternalModuleDeclaration(node);
              } else if (tokenIsIdentifier(this.state.type)) {
                node.kind = "module";
                return this.tsParseModuleOrNamespaceDeclaration(node);
              }
            }
            break;
          case 128:
            if (this.tsCheckLineTerminator(next) && tokenIsIdentifier(this.state.type)) {
              node.kind = "namespace";
              return this.tsParseModuleOrNamespaceDeclaration(node);
            }
            break;
          case 130:
            if (this.tsCheckLineTerminator(next) && tokenIsIdentifier(this.state.type)) {
              return this.tsParseTypeAliasDeclaration(node);
            }
            break;
        }
      }
      tsCheckLineTerminator(next) {
        if (next) {
          if (this.hasFollowingLineBreak()) return false;
          this.next();
          return true;
        }
        return !this.isLineTerminator();
      }
      tsTryParseGenericAsyncArrowFunction(startLoc) {
        if (!this.match(47)) return;
        const oldMaybeInArrowParameters = this.state.maybeInArrowParameters;
        this.state.maybeInArrowParameters = true;
        const res = this.tsTryParseAndCatch(() => {
          const node = this.startNodeAt(startLoc);
          node.typeParameters = this.tsParseTypeParameters(this.tsParseConstModifier);
          super.parseFunctionParams(node);
          node.returnType = this.tsTryParseTypeOrTypePredicateAnnotation();
          this.expect(19);
          return node;
        });
        this.state.maybeInArrowParameters = oldMaybeInArrowParameters;
        if (!res) return;
        return super.parseArrowExpression(res, null, true);
      }
      tsParseTypeArgumentsInExpression() {
        if (this.reScan_lt() !== 47) return;
        return this.tsParseTypeArguments();
      }
      tsParseTypeArguments() {
        const node = this.startNode();
        node.params = this.tsInType(() => this.tsInTopLevelContext(() => {
          this.expect(47);
          return this.tsParseDelimitedList("TypeParametersOrArguments", this.tsParseType.bind(this));
        }));
        if (node.params.length === 0) {
          this.raise(TSErrors.EmptyTypeArguments, node);
        } else if (!this.state.inType && this.curContext() === types.brace) {
          this.reScan_lt_gt();
        }
        this.expect(48);
        return this.finishNode(node, "TSTypeParameterInstantiation");
      }
      tsIsDeclarationStart() {
        return tokenIsTSDeclarationStart(this.state.type);
      }
      isExportDefaultSpecifier() {
        if (this.tsIsDeclarationStart()) return false;
        return super.isExportDefaultSpecifier();
      }
      parseBindingElement(flags, decorators) {
        const startLoc = decorators.length ? decorators[0].loc.start : this.state.startLoc;
        const modified = {};
        this.tsParseModifiers({
          allowedModifiers: ["public", "private", "protected", "override", "readonly"]
        }, modified);
        const accessibility = modified.accessibility;
        const override = modified.override;
        const readonly = modified.readonly;
        if (!(flags & 4) && (accessibility || readonly || override)) {
          this.raise(TSErrors.UnexpectedParameterModifier, startLoc);
        }
        const left = this.parseMaybeDefault();
        if (flags & 2) {
          this.parseFunctionParamType(left);
        }
        const elt = this.parseMaybeDefault(left.loc.start, left);
        if (accessibility || readonly || override) {
          const pp = this.startNodeAt(startLoc);
          if (decorators.length) {
            pp.decorators = decorators;
          }
          if (accessibility) pp.accessibility = accessibility;
          if (readonly) pp.readonly = readonly;
          if (override) pp.override = override;
          if (elt.type !== "Identifier" && elt.type !== "AssignmentPattern") {
            this.raise(TSErrors.UnsupportedParameterPropertyKind, pp);
          }
          pp.parameter = elt;
          return this.finishNode(pp, "TSParameterProperty");
        }
        if (decorators.length) {
          left.decorators = decorators;
        }
        return elt;
      }
      isSimpleParameter(node) {
        return node.type === "TSParameterProperty" && super.isSimpleParameter(node.parameter) || super.isSimpleParameter(node);
      }
      tsDisallowOptionalPattern(node) {
        for (const param of node.params) {
          if (param.type !== "Identifier" && param.optional && !this.state.isAmbientContext) {
            this.raise(TSErrors.PatternIsOptional, param);
          }
        }
      }
      setArrowFunctionParameters(node, params, trailingCommaLoc) {
        super.setArrowFunctionParameters(node, params, trailingCommaLoc);
        this.tsDisallowOptionalPattern(node);
      }
      parseFunctionBodyAndFinish(node, type, isMethod = false) {
        if (this.match(14)) {
          node.returnType = this.tsParseTypeOrTypePredicateAnnotation(14);
        }
        const bodilessType = type === "FunctionDeclaration" ? "TSDeclareFunction" : type === "ClassMethod" || type === "ClassPrivateMethod" ? "TSDeclareMethod" : void 0;
        if (bodilessType && !this.match(5) && this.isLineTerminator()) {
          return this.finishNode(node, bodilessType);
        }
        if (bodilessType === "TSDeclareFunction" && this.state.isAmbientContext) {
          this.raise(TSErrors.DeclareFunctionHasImplementation, node);
          if (node.declare) {
            return super.parseFunctionBodyAndFinish(node, bodilessType, isMethod);
          }
        }
        this.tsDisallowOptionalPattern(node);
        return super.parseFunctionBodyAndFinish(node, type, isMethod);
      }
      registerFunctionStatementId(node) {
        if (!node.body && node.id) {
          this.checkIdentifier(node.id, 1024);
        } else {
          super.registerFunctionStatementId(node);
        }
      }
      tsCheckForInvalidTypeCasts(items) {
        items.forEach((node) => {
          if ((node == null ? void 0 : node.type) === "TSTypeCastExpression") {
            this.raise(TSErrors.UnexpectedTypeAnnotation, node.typeAnnotation);
          }
        });
      }
      toReferencedList(exprList, isInParens) {
        this.tsCheckForInvalidTypeCasts(exprList);
        return exprList;
      }
      parseArrayLike(close2, isTuple, refExpressionErrors) {
        const node = super.parseArrayLike(close2, isTuple, refExpressionErrors);
        if (node.type === "ArrayExpression") {
          this.tsCheckForInvalidTypeCasts(node.elements);
        }
        return node;
      }
      parseSubscript(base, startLoc, noCalls, state) {
        if (!this.hasPrecedingLineBreak() && this.match(35)) {
          this.state.canStartJSXElement = false;
          this.next();
          const nonNullExpression = this.startNodeAt(startLoc);
          nonNullExpression.expression = base;
          return this.finishNode(nonNullExpression, "TSNonNullExpression");
        }
        let isOptionalCall = false;
        if (this.match(18) && this.lookaheadCharCode() === 60) {
          if (noCalls) {
            state.stop = true;
            return base;
          }
          state.optionalChainMember = isOptionalCall = true;
          this.next();
        }
        if (this.match(47) || this.match(51)) {
          let missingParenErrorLoc;
          const result = this.tsTryParseAndCatch(() => {
            if (!noCalls && this.atPossibleAsyncArrow(base)) {
              const asyncArrowFn = this.tsTryParseGenericAsyncArrowFunction(startLoc);
              if (asyncArrowFn) {
                state.stop = true;
                return asyncArrowFn;
              }
            }
            const typeArguments = this.tsParseTypeArgumentsInExpression();
            if (!typeArguments) return;
            if (isOptionalCall && !this.match(10)) {
              missingParenErrorLoc = this.state.curPosition();
              return;
            }
            if (tokenIsTemplate(this.state.type)) {
              const result2 = super.parseTaggedTemplateExpression(base, startLoc, state);
              result2.typeParameters = typeArguments;
              return result2;
            }
            if (!noCalls && this.eat(10)) {
              const node2 = this.startNodeAt(startLoc);
              node2.callee = base;
              node2.arguments = this.parseCallExpressionArguments();
              this.tsCheckForInvalidTypeCasts(node2.arguments);
              node2.typeParameters = typeArguments;
              if (state.optionalChainMember) {
                node2.optional = isOptionalCall;
              }
              return this.finishCallExpression(node2, state.optionalChainMember);
            }
            const tokenType = this.state.type;
            if (tokenType === 48 || tokenType === 52 || tokenType !== 10 && tokenType !== 93 && tokenType !== 120 && tokenCanStartExpression(tokenType) && !this.hasPrecedingLineBreak()) {
              return;
            }
            const node = this.startNodeAt(startLoc);
            node.expression = base;
            node.typeParameters = typeArguments;
            return this.finishNode(node, "TSInstantiationExpression");
          });
          if (missingParenErrorLoc) {
            this.unexpected(missingParenErrorLoc, 10);
          }
          if (result) {
            if (result.type === "TSInstantiationExpression") {
              if (this.match(16) || this.match(18) && this.lookaheadCharCode() !== 40) {
                this.raise(TSErrors.InvalidPropertyAccessAfterInstantiationExpression, this.state.startLoc);
              }
              if (!this.match(16) && !this.match(18)) {
                result.expression = super.stopParseSubscript(base, state);
              }
            }
            return result;
          }
        }
        return super.parseSubscript(base, startLoc, noCalls, state);
      }
      parseNewCallee(node) {
        var _callee$extra;
        super.parseNewCallee(node);
        const {
          callee
        } = node;
        if (callee.type === "TSInstantiationExpression" && !((_callee$extra = callee.extra) != null && _callee$extra.parenthesized)) {
          node.typeParameters = callee.typeParameters;
          node.callee = callee.expression;
        }
      }
      parseExprOp(left, leftStartLoc, minPrec) {
        let isSatisfies;
        if (tokenOperatorPrecedence(58) > minPrec && !this.hasPrecedingLineBreak() && (this.isContextual(93) || (isSatisfies = this.isContextual(120)))) {
          const node = this.startNodeAt(leftStartLoc);
          node.expression = left;
          node.typeAnnotation = this.tsInType(() => {
            this.next();
            if (this.match(75)) {
              if (isSatisfies) {
                this.raise(Errors.UnexpectedKeyword, this.state.startLoc, {
                  keyword: "const"
                });
              }
              return this.tsParseTypeReference();
            }
            return this.tsParseType();
          });
          this.finishNode(node, isSatisfies ? "TSSatisfiesExpression" : "TSAsExpression");
          this.reScan_lt_gt();
          return this.parseExprOp(node, leftStartLoc, minPrec);
        }
        return super.parseExprOp(left, leftStartLoc, minPrec);
      }
      checkReservedWord(word, startLoc, checkKeywords, isBinding) {
        if (!this.state.isAmbientContext) {
          super.checkReservedWord(word, startLoc, checkKeywords, isBinding);
        }
      }
      checkImportReflection(node) {
        super.checkImportReflection(node);
        if (node.module && node.importKind !== "value") {
          this.raise(TSErrors.ImportReflectionHasImportType, node.specifiers[0].loc.start);
        }
      }
      checkDuplicateExports() {
      }
      isPotentialImportPhase(isExport) {
        if (super.isPotentialImportPhase(isExport)) return true;
        if (this.isContextual(130)) {
          const ch = this.lookaheadCharCode();
          return isExport ? ch === 123 || ch === 42 : ch !== 61;
        }
        return !isExport && this.isContextual(87);
      }
      applyImportPhase(node, isExport, phase, loc) {
        super.applyImportPhase(node, isExport, phase, loc);
        if (isExport) {
          node.exportKind = phase === "type" ? "type" : "value";
        } else {
          node.importKind = phase === "type" || phase === "typeof" ? phase : "value";
        }
      }
      parseImport(node) {
        if (this.match(134)) {
          node.importKind = "value";
          return super.parseImport(node);
        }
        let importNode;
        if (tokenIsIdentifier(this.state.type) && this.lookaheadCharCode() === 61) {
          node.importKind = "value";
          return this.tsParseImportEqualsDeclaration(node);
        } else if (this.isContextual(130)) {
          const maybeDefaultIdentifier = this.parseMaybeImportPhase(node, false);
          if (this.lookaheadCharCode() === 61) {
            return this.tsParseImportEqualsDeclaration(node, maybeDefaultIdentifier);
          } else {
            importNode = super.parseImportSpecifiersAndAfter(node, maybeDefaultIdentifier);
          }
        } else {
          importNode = super.parseImport(node);
        }
        if (importNode.importKind === "type" && importNode.specifiers.length > 1 && importNode.specifiers[0].type === "ImportDefaultSpecifier") {
          this.raise(TSErrors.TypeImportCannotSpecifyDefaultAndNamed, importNode);
        }
        return importNode;
      }
      parseExport(node, decorators) {
        if (this.match(83)) {
          const nodeImportEquals = node;
          this.next();
          let maybeDefaultIdentifier = null;
          if (this.isContextual(130) && this.isPotentialImportPhase(false)) {
            maybeDefaultIdentifier = this.parseMaybeImportPhase(nodeImportEquals, false);
          } else {
            nodeImportEquals.importKind = "value";
          }
          const declaration = this.tsParseImportEqualsDeclaration(nodeImportEquals, maybeDefaultIdentifier, true);
          return declaration;
        } else if (this.eat(29)) {
          const assign = node;
          assign.expression = super.parseExpression();
          this.semicolon();
          this.sawUnambiguousESM = true;
          return this.finishNode(assign, "TSExportAssignment");
        } else if (this.eatContextual(93)) {
          const decl = node;
          this.expectContextual(128);
          decl.id = this.parseIdentifier();
          this.semicolon();
          return this.finishNode(decl, "TSNamespaceExportDeclaration");
        } else {
          return super.parseExport(node, decorators);
        }
      }
      isAbstractClass() {
        return this.isContextual(124) && this.isLookaheadContextual("class");
      }
      parseExportDefaultExpression() {
        if (this.isAbstractClass()) {
          const cls = this.startNode();
          this.next();
          cls.abstract = true;
          return this.parseClass(cls, true, true);
        }
        if (this.match(129)) {
          const result = this.tsParseInterfaceDeclaration(this.startNode());
          if (result) return result;
        }
        return super.parseExportDefaultExpression();
      }
      parseVarStatement(node, kind, allowMissingInitializer = false) {
        const {
          isAmbientContext
        } = this.state;
        const declaration = super.parseVarStatement(node, kind, allowMissingInitializer || isAmbientContext);
        if (!isAmbientContext) return declaration;
        if (!node.declare && (kind === "using" || kind === "await using")) {
          this.raiseOverwrite(TSErrors.UsingDeclarationInAmbientContext, node, kind);
          return declaration;
        }
        for (const {
          id,
          init
        } of declaration.declarations) {
          if (!init) continue;
          if (kind === "var" || kind === "let" || !!id.typeAnnotation) {
            this.raise(TSErrors.InitializerNotAllowedInAmbientContext, init);
          } else if (!isValidAmbientConstInitializer(init, this.hasPlugin("estree"))) {
            this.raise(TSErrors.ConstInitializerMustBeStringOrNumericLiteralOrLiteralEnumReference, init);
          }
        }
        return declaration;
      }
      parseStatementContent(flags, decorators) {
        if (!this.state.containsEsc) {
          switch (this.state.type) {
            case 75: {
              if (this.isLookaheadContextual("enum")) {
                const node = this.startNode();
                this.expect(75);
                return this.tsParseEnumDeclaration(node, {
                  const: true
                });
              }
              break;
            }
            case 124:
            case 125: {
              if (this.nextTokenIsIdentifierAndNotTSRelationalOperatorOnSameLine()) {
                const token = this.state.type;
                const node = this.startNode();
                this.next();
                const declaration = token === 125 ? this.tsTryParseDeclare(node) : this.tsParseAbstractDeclaration(node, decorators);
                if (declaration) {
                  if (token === 125) {
                    declaration.declare = true;
                  }
                  return declaration;
                } else {
                  node.expression = this.createIdentifier(this.startNodeAt(node.loc.start), token === 125 ? "declare" : "abstract");
                  this.semicolon(false);
                  return this.finishNode(node, "ExpressionStatement");
                }
              }
              break;
            }
            case 126:
              return this.tsParseEnumDeclaration(this.startNode());
            case 112: {
              const nextCh = this.lookaheadCharCode();
              if (nextCh === 123) {
                const node = this.startNode();
                return this.tsParseAmbientExternalModuleDeclaration(node);
              }
              break;
            }
            case 129: {
              const result = this.tsParseInterfaceDeclaration(this.startNode());
              if (result) return result;
              break;
            }
            case 127: {
              if (this.nextTokenIsIdentifierOrStringLiteralOnSameLine()) {
                const node = this.startNode();
                this.next();
                return this.tsParseDeclaration(node, 127, false, decorators);
              }
              break;
            }
            case 128: {
              if (this.nextTokenIsIdentifierOnSameLine()) {
                const node = this.startNode();
                this.next();
                return this.tsParseDeclaration(node, 128, false, decorators);
              }
              break;
            }
            case 130: {
              if (this.nextTokenIsIdentifierOnSameLine()) {
                const node = this.startNode();
                this.next();
                return this.tsParseTypeAliasDeclaration(node);
              }
              break;
            }
          }
        }
        return super.parseStatementContent(flags, decorators);
      }
      parseAccessModifier() {
        return this.tsParseModifier(["public", "protected", "private"]);
      }
      tsHasSomeModifiers(member, modifiers) {
        return modifiers.some((modifier) => {
          if (tsIsAccessModifier(modifier)) {
            return member.accessibility === modifier;
          }
          return !!member[modifier];
        });
      }
      tsIsStartOfStaticBlocks() {
        return this.isContextual(106) && this.lookaheadCharCode() === 123;
      }
      parseClassMember(classBody, member, state) {
        const modifiers = ["declare", "private", "public", "protected", "override", "abstract", "readonly", "static"];
        this.tsParseModifiers({
          allowedModifiers: modifiers,
          disallowedModifiers: ["in", "out"],
          stopOnStartOfClassStaticBlock: true,
          errorTemplate: TSErrors.InvalidModifierOnTypeParameterPositions
        }, member);
        const callParseClassMemberWithIsStatic = () => {
          if (this.tsIsStartOfStaticBlocks()) {
            this.next();
            this.next();
            if (this.tsHasSomeModifiers(member, modifiers)) {
              this.raise(TSErrors.StaticBlockCannotHaveModifier, this.state.curPosition());
            }
            super.parseClassStaticBlock(classBody, member);
          } else {
            this.parseClassMemberWithIsStatic(classBody, member, state, !!member.static);
          }
        };
        if (member.declare) {
          this.tsInAmbientContext(callParseClassMemberWithIsStatic);
        } else {
          callParseClassMemberWithIsStatic();
        }
      }
      parseClassMemberWithIsStatic(classBody, member, state, isStatic) {
        const idx = this.tsTryParseIndexSignature(member);
        if (idx) {
          classBody.body.push(idx);
          if (member.abstract) {
            this.raise(TSErrors.IndexSignatureHasAbstract, member);
          }
          if (member.accessibility) {
            this.raise(TSErrors.IndexSignatureHasAccessibility, member, {
              modifier: member.accessibility
            });
          }
          if (member.declare) {
            this.raise(TSErrors.IndexSignatureHasDeclare, member);
          }
          if (member.override) {
            this.raise(TSErrors.IndexSignatureHasOverride, member);
          }
          return;
        }
        if (!this.state.inAbstractClass && member.abstract) {
          this.raise(TSErrors.NonAbstractClassHasAbstractMethod, member);
        }
        if (member.override) {
          if (!state.hadSuperClass) {
            this.raise(TSErrors.OverrideNotInSubClass, member);
          }
        }
        super.parseClassMemberWithIsStatic(classBody, member, state, isStatic);
      }
      parsePostMemberNameModifiers(methodOrProp) {
        const optional = this.eat(17);
        if (optional) methodOrProp.optional = true;
        if (methodOrProp.readonly && this.match(10)) {
          this.raise(TSErrors.ClassMethodHasReadonly, methodOrProp);
        }
        if (methodOrProp.declare && this.match(10)) {
          this.raise(TSErrors.ClassMethodHasDeclare, methodOrProp);
        }
      }
      shouldParseExportDeclaration() {
        if (this.tsIsDeclarationStart()) return true;
        return super.shouldParseExportDeclaration();
      }
      parseConditional(expr, startLoc, refExpressionErrors) {
        if (!this.match(17)) return expr;
        if (this.state.maybeInArrowParameters) {
          const nextCh = this.lookaheadCharCode();
          if (nextCh === 44 || nextCh === 61 || nextCh === 58 || nextCh === 41) {
            this.setOptionalParametersError(refExpressionErrors);
            return expr;
          }
        }
        return super.parseConditional(expr, startLoc, refExpressionErrors);
      }
      parseParenItem(node, startLoc) {
        const newNode = super.parseParenItem(node, startLoc);
        if (this.eat(17)) {
          newNode.optional = true;
          this.resetEndLocation(node);
        }
        if (this.match(14)) {
          const typeCastNode = this.startNodeAt(startLoc);
          typeCastNode.expression = node;
          typeCastNode.typeAnnotation = this.tsParseTypeAnnotation();
          return this.finishNode(typeCastNode, "TSTypeCastExpression");
        }
        return node;
      }
      parseExportDeclaration(node) {
        if (!this.state.isAmbientContext && this.isContextual(125)) {
          return this.tsInAmbientContext(() => this.parseExportDeclaration(node));
        }
        const startLoc = this.state.startLoc;
        const isDeclare = this.eatContextual(125);
        if (isDeclare && (this.isContextual(125) || !this.shouldParseExportDeclaration())) {
          throw this.raise(TSErrors.ExpectedAmbientAfterExportDeclare, this.state.startLoc);
        }
        const isIdentifier = tokenIsIdentifier(this.state.type);
        const declaration = isIdentifier && this.tsTryParseExportDeclaration() || super.parseExportDeclaration(node);
        if (!declaration) return null;
        if (declaration.type === "TSInterfaceDeclaration" || declaration.type === "TSTypeAliasDeclaration" || isDeclare) {
          node.exportKind = "type";
        }
        if (isDeclare && declaration.type !== "TSImportEqualsDeclaration") {
          this.resetStartLocation(declaration, startLoc);
          declaration.declare = true;
        }
        return declaration;
      }
      parseClassId(node, isStatement, optionalId, bindingType) {
        if ((!isStatement || optionalId) && this.isContextual(113)) {
          return;
        }
        super.parseClassId(node, isStatement, optionalId, node.declare ? 1024 : 8331);
        const typeParameters = this.tsTryParseTypeParameters(this.tsParseInOutConstModifiers);
        if (typeParameters) node.typeParameters = typeParameters;
      }
      parseClassPropertyAnnotation(node) {
        if (!node.optional) {
          if (this.eat(35)) {
            node.definite = true;
          } else if (this.eat(17)) {
            node.optional = true;
          }
        }
        const type = this.tsTryParseTypeAnnotation();
        if (type) node.typeAnnotation = type;
      }
      parseClassProperty(node) {
        this.parseClassPropertyAnnotation(node);
        if (this.state.isAmbientContext && !(node.readonly && !node.typeAnnotation) && this.match(29)) {
          this.raise(TSErrors.DeclareClassFieldHasInitializer, this.state.startLoc);
        }
        if (node.abstract && this.match(29)) {
          const {
            key
          } = node;
          this.raise(TSErrors.AbstractPropertyHasInitializer, this.state.startLoc, {
            propertyName: key.type === "Identifier" && !node.computed ? key.name : `[${this.input.slice(this.offsetToSourcePos(key.start), this.offsetToSourcePos(key.end))}]`
          });
        }
        return super.parseClassProperty(node);
      }
      parseClassPrivateProperty(node) {
        if (node.abstract) {
          this.raise(TSErrors.PrivateElementHasAbstract, node);
        }
        if (node.accessibility) {
          this.raise(TSErrors.PrivateElementHasAccessibility, node, {
            modifier: node.accessibility
          });
        }
        this.parseClassPropertyAnnotation(node);
        return super.parseClassPrivateProperty(node);
      }
      parseClassAccessorProperty(node) {
        this.parseClassPropertyAnnotation(node);
        if (node.optional) {
          this.raise(TSErrors.AccessorCannotBeOptional, node);
        }
        return super.parseClassAccessorProperty(node);
      }
      pushClassMethod(classBody, method, isGenerator, isAsync, isConstructor, allowsDirectSuper) {
        const typeParameters = this.tsTryParseTypeParameters(this.tsParseConstModifier);
        if (typeParameters && isConstructor) {
          this.raise(TSErrors.ConstructorHasTypeParameters, typeParameters);
        }
        const {
          declare = false,
          kind
        } = method;
        if (declare && (kind === "get" || kind === "set")) {
          this.raise(TSErrors.DeclareAccessor, method, {
            kind
          });
        }
        if (typeParameters) method.typeParameters = typeParameters;
        super.pushClassMethod(classBody, method, isGenerator, isAsync, isConstructor, allowsDirectSuper);
      }
      pushClassPrivateMethod(classBody, method, isGenerator, isAsync) {
        const typeParameters = this.tsTryParseTypeParameters(this.tsParseConstModifier);
        if (typeParameters) method.typeParameters = typeParameters;
        super.pushClassPrivateMethod(classBody, method, isGenerator, isAsync);
      }
      declareClassPrivateMethodInScope(node, kind) {
        if (node.type === "TSDeclareMethod") return;
        if (node.type === "MethodDefinition" && node.value.body == null) {
          return;
        }
        super.declareClassPrivateMethodInScope(node, kind);
      }
      parseClassSuper(node) {
        super.parseClassSuper(node);
        if (node.superClass) {
          if (node.superClass.type === "TSInstantiationExpression") {
            const tsInstantiationExpression = node.superClass;
            const superClass2 = tsInstantiationExpression.expression;
            this.takeSurroundingComments(superClass2, superClass2.start, superClass2.end);
            const superTypeArguments = tsInstantiationExpression.typeParameters;
            this.takeSurroundingComments(superTypeArguments, superTypeArguments.start, superTypeArguments.end);
            node.superClass = superClass2;
            node.superTypeParameters = superTypeArguments;
          } else if (this.match(47) || this.match(51)) {
            node.superTypeParameters = this.tsParseTypeArgumentsInExpression();
          }
        }
        if (this.eatContextual(113)) {
          node.implements = this.tsParseHeritageClause("implements");
        }
      }
      parseObjPropValue(prop, startLoc, isGenerator, isAsync, isPattern, isAccessor, refExpressionErrors) {
        const typeParameters = this.tsTryParseTypeParameters(this.tsParseConstModifier);
        if (typeParameters) prop.typeParameters = typeParameters;
        return super.parseObjPropValue(prop, startLoc, isGenerator, isAsync, isPattern, isAccessor, refExpressionErrors);
      }
      parseFunctionParams(node, isConstructor) {
        const typeParameters = this.tsTryParseTypeParameters(this.tsParseConstModifier);
        if (typeParameters) node.typeParameters = typeParameters;
        super.parseFunctionParams(node, isConstructor);
      }
      parseVarId(decl, kind) {
        super.parseVarId(decl, kind);
        if (decl.id.type === "Identifier" && !this.hasPrecedingLineBreak() && this.eat(35)) {
          decl.definite = true;
        }
        const type = this.tsTryParseTypeAnnotation();
        if (type) {
          decl.id.typeAnnotation = type;
          this.resetEndLocation(decl.id);
        }
      }
      parseAsyncArrowFromCallExpression(node, call) {
        if (this.match(14)) {
          node.returnType = this.tsParseTypeAnnotation();
        }
        return super.parseAsyncArrowFromCallExpression(node, call);
      }
      parseMaybeAssign(refExpressionErrors, afterLeftParse) {
        var _jsx, _jsx2, _typeCast, _jsx3, _typeCast2;
        let state;
        let jsx2;
        let typeCast;
        if (this.hasPlugin("jsx") && (this.match(143) || this.match(47))) {
          state = this.state.clone();
          jsx2 = this.tryParse(() => super.parseMaybeAssign(refExpressionErrors, afterLeftParse), state);
          if (!jsx2.error) return jsx2.node;
          const {
            context
          } = this.state;
          const currentContext = context[context.length - 1];
          if (currentContext === types.j_oTag || currentContext === types.j_expr) {
            context.pop();
          }
        }
        if (!((_jsx = jsx2) != null && _jsx.error) && !this.match(47)) {
          return super.parseMaybeAssign(refExpressionErrors, afterLeftParse);
        }
        if (!state || state === this.state) state = this.state.clone();
        let typeParameters;
        const arrow = this.tryParse((abort) => {
          var _expr$extra, _typeParameters;
          typeParameters = this.tsParseTypeParameters(this.tsParseConstModifier);
          const expr = super.parseMaybeAssign(refExpressionErrors, afterLeftParse);
          if (expr.type !== "ArrowFunctionExpression" || (_expr$extra = expr.extra) != null && _expr$extra.parenthesized) {
            abort();
          }
          if (((_typeParameters = typeParameters) == null ? void 0 : _typeParameters.params.length) !== 0) {
            this.resetStartLocationFromNode(expr, typeParameters);
          }
          expr.typeParameters = typeParameters;
          return expr;
        }, state);
        if (!arrow.error && !arrow.aborted) {
          if (typeParameters) this.reportReservedArrowTypeParam(typeParameters);
          return arrow.node;
        }
        if (!jsx2) {
          assert(!this.hasPlugin("jsx"));
          typeCast = this.tryParse(() => super.parseMaybeAssign(refExpressionErrors, afterLeftParse), state);
          if (!typeCast.error) return typeCast.node;
        }
        if ((_jsx2 = jsx2) != null && _jsx2.node) {
          this.state = jsx2.failState;
          return jsx2.node;
        }
        if (arrow.node) {
          this.state = arrow.failState;
          if (typeParameters) this.reportReservedArrowTypeParam(typeParameters);
          return arrow.node;
        }
        if ((_typeCast = typeCast) != null && _typeCast.node) {
          this.state = typeCast.failState;
          return typeCast.node;
        }
        throw ((_jsx3 = jsx2) == null ? void 0 : _jsx3.error) || arrow.error || ((_typeCast2 = typeCast) == null ? void 0 : _typeCast2.error);
      }
      reportReservedArrowTypeParam(node) {
        var _node$extra2;
        if (node.params.length === 1 && !node.params[0].constraint && !((_node$extra2 = node.extra) != null && _node$extra2.trailingComma) && this.getPluginOption("typescript", "disallowAmbiguousJSXLike")) {
          this.raise(TSErrors.ReservedArrowTypeParam, node);
        }
      }
      parseMaybeUnary(refExpressionErrors, sawUnary) {
        if (!this.hasPlugin("jsx") && this.match(47)) {
          return this.tsParseTypeAssertion();
        }
        return super.parseMaybeUnary(refExpressionErrors, sawUnary);
      }
      parseArrow(node) {
        if (this.match(14)) {
          const result = this.tryParse((abort) => {
            const returnType = this.tsParseTypeOrTypePredicateAnnotation(14);
            if (this.canInsertSemicolon() || !this.match(19)) abort();
            return returnType;
          });
          if (result.aborted) return;
          if (!result.thrown) {
            if (result.error) this.state = result.failState;
            node.returnType = result.node;
          }
        }
        return super.parseArrow(node);
      }
      parseFunctionParamType(param) {
        if (this.eat(17)) {
          param.optional = true;
        }
        const type = this.tsTryParseTypeAnnotation();
        if (type) param.typeAnnotation = type;
        this.resetEndLocation(param);
        return param;
      }
      isAssignable(node, isBinding) {
        switch (node.type) {
          case "TSTypeCastExpression":
            return this.isAssignable(node.expression, isBinding);
          case "TSParameterProperty":
            return true;
          default:
            return super.isAssignable(node, isBinding);
        }
      }
      toAssignable(node, isLHS = false) {
        switch (node.type) {
          case "ParenthesizedExpression":
            this.toAssignableParenthesizedExpression(node, isLHS);
            break;
          case "TSAsExpression":
          case "TSSatisfiesExpression":
          case "TSNonNullExpression":
          case "TSTypeAssertion":
            if (isLHS) {
              this.expressionScope.recordArrowParameterBindingError(TSErrors.UnexpectedTypeCastInParameter, node);
            } else {
              this.raise(TSErrors.UnexpectedTypeCastInParameter, node);
            }
            this.toAssignable(node.expression, isLHS);
            break;
          case "AssignmentExpression":
            if (!isLHS && node.left.type === "TSTypeCastExpression") {
              node.left = this.typeCastToParameter(node.left);
            }
          default:
            super.toAssignable(node, isLHS);
        }
      }
      toAssignableParenthesizedExpression(node, isLHS) {
        switch (node.expression.type) {
          case "TSAsExpression":
          case "TSSatisfiesExpression":
          case "TSNonNullExpression":
          case "TSTypeAssertion":
          case "ParenthesizedExpression":
            this.toAssignable(node.expression, isLHS);
            break;
          default:
            super.toAssignable(node, isLHS);
        }
      }
      checkToRestConversion(node, allowPattern) {
        switch (node.type) {
          case "TSAsExpression":
          case "TSSatisfiesExpression":
          case "TSTypeAssertion":
          case "TSNonNullExpression":
            this.checkToRestConversion(node.expression, false);
            break;
          default:
            super.checkToRestConversion(node, allowPattern);
        }
      }
      isValidLVal(type, disallowCallExpression, isUnparenthesizedInAssign, binding) {
        switch (type) {
          case "TSTypeCastExpression":
            return true;
          case "TSParameterProperty":
            return "parameter";
          case "TSNonNullExpression":
            return "expression";
          case "TSAsExpression":
          case "TSSatisfiesExpression":
          case "TSTypeAssertion":
            return (binding !== 64 || !isUnparenthesizedInAssign) && ["expression", true];
          default:
            return super.isValidLVal(type, disallowCallExpression, isUnparenthesizedInAssign, binding);
        }
      }
      parseBindingAtom() {
        if (this.state.type === 78) {
          return this.parseIdentifier(true);
        }
        return super.parseBindingAtom();
      }
      parseMaybeDecoratorArguments(expr, startLoc) {
        if (this.match(47) || this.match(51)) {
          const typeArguments = this.tsParseTypeArgumentsInExpression();
          if (this.match(10)) {
            const call = super.parseMaybeDecoratorArguments(expr, startLoc);
            call.typeParameters = typeArguments;
            return call;
          }
          this.unexpected(null, 10);
        }
        return super.parseMaybeDecoratorArguments(expr, startLoc);
      }
      checkCommaAfterRest(close2) {
        if (this.state.isAmbientContext && this.match(12) && this.lookaheadCharCode() === close2) {
          this.next();
          return false;
        }
        return super.checkCommaAfterRest(close2);
      }
      isClassMethod() {
        return this.match(47) || super.isClassMethod();
      }
      isClassProperty() {
        return this.match(35) || this.match(14) || super.isClassProperty();
      }
      parseMaybeDefault(startLoc, left) {
        const node = super.parseMaybeDefault(startLoc, left);
        if (node.type === "AssignmentPattern" && node.typeAnnotation && node.right.start < node.typeAnnotation.start) {
          this.raise(TSErrors.TypeAnnotationAfterAssign, node.typeAnnotation);
        }
        return node;
      }
      getTokenFromCode(code2) {
        if (this.state.inType) {
          if (code2 === 62) {
            this.finishOp(48, 1);
            return;
          }
          if (code2 === 60) {
            this.finishOp(47, 1);
            return;
          }
        }
        super.getTokenFromCode(code2);
      }
      reScan_lt_gt() {
        const {
          type
        } = this.state;
        if (type === 47) {
          this.state.pos -= 1;
          this.readToken_lt();
        } else if (type === 48) {
          this.state.pos -= 1;
          this.readToken_gt();
        }
      }
      reScan_lt() {
        const {
          type
        } = this.state;
        if (type === 51) {
          this.state.pos -= 2;
          this.finishOp(47, 1);
          return 47;
        }
        return type;
      }
      toAssignableListItem(exprList, index, isLHS) {
        const node = exprList[index];
        if (node.type === "TSTypeCastExpression") {
          exprList[index] = this.typeCastToParameter(node);
        }
        super.toAssignableListItem(exprList, index, isLHS);
      }
      typeCastToParameter(node) {
        node.expression.typeAnnotation = node.typeAnnotation;
        this.resetEndLocation(node.expression, node.typeAnnotation.loc.end);
        return node.expression;
      }
      shouldParseArrow(params) {
        if (this.match(14)) {
          return params.every((expr) => this.isAssignable(expr, true));
        }
        return super.shouldParseArrow(params);
      }
      shouldParseAsyncArrow() {
        return this.match(14) || super.shouldParseAsyncArrow();
      }
      canHaveLeadingDecorator() {
        return super.canHaveLeadingDecorator() || this.isAbstractClass();
      }
      jsxParseOpeningElementAfterName(node) {
        if (this.match(47) || this.match(51)) {
          const typeArguments = this.tsTryParseAndCatch(() => this.tsParseTypeArgumentsInExpression());
          if (typeArguments) {
            node.typeParameters = typeArguments;
          }
        }
        return super.jsxParseOpeningElementAfterName(node);
      }
      getGetterSetterExpectedParamCount(method) {
        const baseCount = super.getGetterSetterExpectedParamCount(method);
        const params = this.getObjectOrClassMethodParams(method);
        const firstParam = params[0];
        const hasContextParam = firstParam && this.isThisParam(firstParam);
        return hasContextParam ? baseCount + 1 : baseCount;
      }
      parseCatchClauseParam() {
        const param = super.parseCatchClauseParam();
        const type = this.tsTryParseTypeAnnotation();
        if (type) {
          param.typeAnnotation = type;
          this.resetEndLocation(param);
        }
        return param;
      }
      tsInAmbientContext(cb) {
        const {
          isAmbientContext: oldIsAmbientContext,
          strict: oldStrict
        } = this.state;
        this.state.isAmbientContext = true;
        this.state.strict = false;
        try {
          return cb();
        } finally {
          this.state.isAmbientContext = oldIsAmbientContext;
          this.state.strict = oldStrict;
        }
      }
      parseClass(node, isStatement, optionalId) {
        const oldInAbstractClass = this.state.inAbstractClass;
        this.state.inAbstractClass = !!node.abstract;
        try {
          return super.parseClass(node, isStatement, optionalId);
        } finally {
          this.state.inAbstractClass = oldInAbstractClass;
        }
      }
      tsParseAbstractDeclaration(node, decorators) {
        if (this.match(80)) {
          node.abstract = true;
          return this.maybeTakeDecorators(decorators, this.parseClass(node, true, false));
        } else if (this.isContextual(129)) {
          if (!this.hasFollowingLineBreak()) {
            node.abstract = true;
            this.raise(TSErrors.NonClassMethodPropertyHasAbstractModifier, node);
            return this.tsParseInterfaceDeclaration(node);
          } else {
            return null;
          }
        }
        throw this.unexpected(null, 80);
      }
      parseMethod(node, isGenerator, isAsync, isConstructor, allowDirectSuper, type, inClassScope) {
        const method = super.parseMethod(node, isGenerator, isAsync, isConstructor, allowDirectSuper, type, inClassScope);
        if (method.abstract || method.type === "TSAbstractMethodDefinition") {
          const hasEstreePlugin = this.hasPlugin("estree");
          const methodFn = hasEstreePlugin ? method.value : method;
          if (methodFn.body) {
            const {
              key
            } = method;
            this.raise(TSErrors.AbstractMethodHasImplementation, method, {
              methodName: key.type === "Identifier" && !method.computed ? key.name : `[${this.input.slice(this.offsetToSourcePos(key.start), this.offsetToSourcePos(key.end))}]`
            });
          }
        }
        return method;
      }
      tsParseTypeParameterName() {
        const typeName = this.parseIdentifier();
        return typeName.name;
      }
      shouldParseAsAmbientContext() {
        return !!this.getPluginOption("typescript", "dts");
      }
      parse() {
        if (this.shouldParseAsAmbientContext()) {
          this.state.isAmbientContext = true;
        }
        return super.parse();
      }
      getExpression() {
        if (this.shouldParseAsAmbientContext()) {
          this.state.isAmbientContext = true;
        }
        return super.getExpression();
      }
      parseExportSpecifier(node, isString, isInTypeExport, isMaybeTypeOnly) {
        if (!isString && isMaybeTypeOnly) {
          this.parseTypeOnlyImportExportSpecifier(node, false, isInTypeExport);
          return this.finishNode(node, "ExportSpecifier");
        }
        node.exportKind = "value";
        return super.parseExportSpecifier(node, isString, isInTypeExport, isMaybeTypeOnly);
      }
      parseImportSpecifier(specifier, importedIsString, isInTypeOnlyImport, isMaybeTypeOnly, bindingType) {
        if (!importedIsString && isMaybeTypeOnly) {
          this.parseTypeOnlyImportExportSpecifier(specifier, true, isInTypeOnlyImport);
          return this.finishNode(specifier, "ImportSpecifier");
        }
        specifier.importKind = "value";
        return super.parseImportSpecifier(specifier, importedIsString, isInTypeOnlyImport, isMaybeTypeOnly, isInTypeOnlyImport ? 4098 : 4096);
      }
      parseTypeOnlyImportExportSpecifier(node, isImport, isInTypeOnlyImportExport) {
        const leftOfAsKey = isImport ? "imported" : "local";
        const rightOfAsKey = isImport ? "local" : "exported";
        let leftOfAs = node[leftOfAsKey];
        let rightOfAs;
        let hasTypeSpecifier = false;
        let canParseAsKeyword = true;
        const loc = leftOfAs.loc.start;
        if (this.isContextual(93)) {
          const firstAs = this.parseIdentifier();
          if (this.isContextual(93)) {
            const secondAs = this.parseIdentifier();
            if (tokenIsKeywordOrIdentifier(this.state.type)) {
              hasTypeSpecifier = true;
              leftOfAs = firstAs;
              rightOfAs = isImport ? this.parseIdentifier() : this.parseModuleExportName();
              canParseAsKeyword = false;
            } else {
              rightOfAs = secondAs;
              canParseAsKeyword = false;
            }
          } else if (tokenIsKeywordOrIdentifier(this.state.type)) {
            canParseAsKeyword = false;
            rightOfAs = isImport ? this.parseIdentifier() : this.parseModuleExportName();
          } else {
            hasTypeSpecifier = true;
            leftOfAs = firstAs;
          }
        } else if (tokenIsKeywordOrIdentifier(this.state.type)) {
          hasTypeSpecifier = true;
          if (isImport) {
            leftOfAs = this.parseIdentifier(true);
            if (!this.isContextual(93)) {
              this.checkReservedWord(leftOfAs.name, leftOfAs.loc.start, true, true);
            }
          } else {
            leftOfAs = this.parseModuleExportName();
          }
        }
        if (hasTypeSpecifier && isInTypeOnlyImportExport) {
          this.raise(isImport ? TSErrors.TypeModifierIsUsedInTypeImports : TSErrors.TypeModifierIsUsedInTypeExports, loc);
        }
        node[leftOfAsKey] = leftOfAs;
        node[rightOfAsKey] = rightOfAs;
        const kindKey = isImport ? "importKind" : "exportKind";
        node[kindKey] = hasTypeSpecifier ? "type" : "value";
        if (canParseAsKeyword && this.eatContextual(93)) {
          node[rightOfAsKey] = isImport ? this.parseIdentifier() : this.parseModuleExportName();
        }
        if (!node[rightOfAsKey]) {
          node[rightOfAsKey] = this.cloneIdentifier(node[leftOfAsKey]);
        }
        if (isImport) {
          this.checkIdentifier(node[rightOfAsKey], hasTypeSpecifier ? 4098 : 4096);
        }
      }
      fillOptionalPropertiesForTSESLint(node) {
        var _node$phase, _node$directive, _node$decorators, _node$optional, _node$typeAnnotation, _node$accessibility, _node$decorators2, _node$override, _node$readonly, _node$static, _node$declare, _node$returnType, _node$typeParameters, _node$optional2, _node$optional3, _node$accessibility2, _node$readonly2, _node$static2, _node$declare2, _node$definite, _node$readonly3, _node$typeAnnotation2, _node$accessibility3, _node$decorators3, _node$override2, _node$optional4, _node$id, _node$abstract, _node$declare3, _node$decorators4, _node$implements, _node$superTypeArgume, _node$typeParameters2, _node$declare4, _node$definite2, _node$const, _node$declare5, _node$computed, _node$qualifier, _node$options, _node$declare6, _node$extends, _node$optional5, _node$readonly4, _node$declare7, _node$global, _node$const2, _node$in, _node$out;
        switch (node.type) {
          case "ImportDeclaration":
            (_node$phase = node.phase) != null ? _node$phase : node.phase = null;
            return;
          case "ExpressionStatement":
            (_node$directive = node.directive) != null ? _node$directive : node.directive = void 0;
            return;
          case "RestElement":
            node.value = void 0;
          case "Identifier":
          case "ArrayPattern":
          case "AssignmentPattern":
          case "ObjectPattern":
            (_node$decorators = node.decorators) != null ? _node$decorators : node.decorators = [];
            (_node$optional = node.optional) != null ? _node$optional : node.optional = false;
            (_node$typeAnnotation = node.typeAnnotation) != null ? _node$typeAnnotation : node.typeAnnotation = void 0;
            return;
          case "TSParameterProperty":
            (_node$accessibility = node.accessibility) != null ? _node$accessibility : node.accessibility = void 0;
            (_node$decorators2 = node.decorators) != null ? _node$decorators2 : node.decorators = [];
            (_node$override = node.override) != null ? _node$override : node.override = false;
            (_node$readonly = node.readonly) != null ? _node$readonly : node.readonly = false;
            (_node$static = node.static) != null ? _node$static : node.static = false;
            return;
          case "TSEmptyBodyFunctionExpression":
            node.body = null;
          case "TSDeclareFunction":
          case "FunctionDeclaration":
          case "FunctionExpression":
          case "ClassMethod":
          case "ClassPrivateMethod":
            (_node$declare = node.declare) != null ? _node$declare : node.declare = false;
            (_node$returnType = node.returnType) != null ? _node$returnType : node.returnType = void 0;
            (_node$typeParameters = node.typeParameters) != null ? _node$typeParameters : node.typeParameters = void 0;
            return;
          case "Property":
            (_node$optional2 = node.optional) != null ? _node$optional2 : node.optional = false;
            return;
          case "TSMethodSignature":
          case "TSPropertySignature":
            (_node$optional3 = node.optional) != null ? _node$optional3 : node.optional = false;
          case "TSIndexSignature":
            (_node$accessibility2 = node.accessibility) != null ? _node$accessibility2 : node.accessibility = void 0;
            (_node$readonly2 = node.readonly) != null ? _node$readonly2 : node.readonly = false;
            (_node$static2 = node.static) != null ? _node$static2 : node.static = false;
            return;
          case "TSAbstractPropertyDefinition":
          case "PropertyDefinition":
          case "TSAbstractAccessorProperty":
          case "AccessorProperty":
            (_node$declare2 = node.declare) != null ? _node$declare2 : node.declare = false;
            (_node$definite = node.definite) != null ? _node$definite : node.definite = false;
            (_node$readonly3 = node.readonly) != null ? _node$readonly3 : node.readonly = false;
            (_node$typeAnnotation2 = node.typeAnnotation) != null ? _node$typeAnnotation2 : node.typeAnnotation = void 0;
          case "TSAbstractMethodDefinition":
          case "MethodDefinition":
            (_node$accessibility3 = node.accessibility) != null ? _node$accessibility3 : node.accessibility = void 0;
            (_node$decorators3 = node.decorators) != null ? _node$decorators3 : node.decorators = [];
            (_node$override2 = node.override) != null ? _node$override2 : node.override = false;
            (_node$optional4 = node.optional) != null ? _node$optional4 : node.optional = false;
            return;
          case "ClassExpression":
            (_node$id = node.id) != null ? _node$id : node.id = null;
          case "ClassDeclaration":
            (_node$abstract = node.abstract) != null ? _node$abstract : node.abstract = false;
            (_node$declare3 = node.declare) != null ? _node$declare3 : node.declare = false;
            (_node$decorators4 = node.decorators) != null ? _node$decorators4 : node.decorators = [];
            (_node$implements = node.implements) != null ? _node$implements : node.implements = [];
            (_node$superTypeArgume = node.superTypeArguments) != null ? _node$superTypeArgume : node.superTypeArguments = void 0;
            (_node$typeParameters2 = node.typeParameters) != null ? _node$typeParameters2 : node.typeParameters = void 0;
            return;
          case "TSTypeAliasDeclaration":
          case "VariableDeclaration":
            (_node$declare4 = node.declare) != null ? _node$declare4 : node.declare = false;
            return;
          case "VariableDeclarator":
            (_node$definite2 = node.definite) != null ? _node$definite2 : node.definite = false;
            return;
          case "TSEnumDeclaration":
            (_node$const = node.const) != null ? _node$const : node.const = false;
            (_node$declare5 = node.declare) != null ? _node$declare5 : node.declare = false;
            return;
          case "TSEnumMember":
            (_node$computed = node.computed) != null ? _node$computed : node.computed = false;
            return;
          case "TSImportType":
            (_node$qualifier = node.qualifier) != null ? _node$qualifier : node.qualifier = null;
            (_node$options = node.options) != null ? _node$options : node.options = null;
            return;
          case "TSInterfaceDeclaration":
            (_node$declare6 = node.declare) != null ? _node$declare6 : node.declare = false;
            (_node$extends = node.extends) != null ? _node$extends : node.extends = [];
            return;
          case "TSMappedType":
            (_node$optional5 = node.optional) != null ? _node$optional5 : node.optional = false;
            (_node$readonly4 = node.readonly) != null ? _node$readonly4 : node.readonly = void 0;
            return;
          case "TSModuleDeclaration":
            (_node$declare7 = node.declare) != null ? _node$declare7 : node.declare = false;
            (_node$global = node.global) != null ? _node$global : node.global = node.kind === "global";
            return;
          case "TSTypeParameter":
            (_node$const2 = node.const) != null ? _node$const2 : node.const = false;
            (_node$in = node.in) != null ? _node$in : node.in = false;
            (_node$out = node.out) != null ? _node$out : node.out = false;
            return;
        }
      }
      chStartsBindingIdentifierAndNotRelationalOperator(ch, pos) {
        if (isIdentifierStart(ch)) {
          keywordAndTSRelationalOperator.lastIndex = pos;
          if (keywordAndTSRelationalOperator.test(this.input)) {
            const endCh = this.codePointAtPos(keywordAndTSRelationalOperator.lastIndex);
            if (!isIdentifierChar(endCh) && endCh !== 92) {
              return false;
            }
          }
          return true;
        } else if (ch === 92) {
          return true;
        } else {
          return false;
        }
      }
      nextTokenIsIdentifierAndNotTSRelationalOperatorOnSameLine() {
        const next = this.nextTokenInLineStart();
        const nextCh = this.codePointAtPos(next);
        return this.chStartsBindingIdentifierAndNotRelationalOperator(nextCh, next);
      }
      nextTokenIsIdentifierOrStringLiteralOnSameLine() {
        const next = this.nextTokenInLineStart();
        const nextCh = this.codePointAtPos(next);
        return this.chStartsBindingIdentifier(nextCh, next) || nextCh === 34 || nextCh === 39;
      }
    };
    function isPossiblyLiteralEnum(expression) {
      if (expression.type !== "MemberExpression") return false;
      const {
        computed,
        property
      } = expression;
      if (computed && property.type !== "StringLiteral" && (property.type !== "TemplateLiteral" || property.expressions.length > 0)) {
        return false;
      }
      return isUncomputedMemberExpressionChain(expression.object);
    }
    function isValidAmbientConstInitializer(expression, estree2) {
      var _expression$extra;
      const {
        type
      } = expression;
      if ((_expression$extra = expression.extra) != null && _expression$extra.parenthesized) {
        return false;
      }
      if (estree2) {
        if (type === "Literal") {
          const {
            value
          } = expression;
          if (typeof value === "string" || typeof value === "boolean") {
            return true;
          }
        }
      } else {
        if (type === "StringLiteral" || type === "BooleanLiteral") {
          return true;
        }
      }
      if (isNumber(expression, estree2) || isNegativeNumber(expression, estree2)) {
        return true;
      }
      if (type === "TemplateLiteral" && expression.expressions.length === 0) {
        return true;
      }
      if (isPossiblyLiteralEnum(expression)) {
        return true;
      }
      return false;
    }
    function isNumber(expression, estree2) {
      if (estree2) {
        return expression.type === "Literal" && (typeof expression.value === "number" || "bigint" in expression);
      }
      return expression.type === "NumericLiteral" || expression.type === "BigIntLiteral";
    }
    function isNegativeNumber(expression, estree2) {
      if (expression.type === "UnaryExpression") {
        const {
          operator,
          argument
        } = expression;
        if (operator === "-" && isNumber(argument, estree2)) {
          return true;
        }
      }
      return false;
    }
    function isUncomputedMemberExpressionChain(expression) {
      if (expression.type === "Identifier") return true;
      if (expression.type !== "MemberExpression" || expression.computed) {
        return false;
      }
      return isUncomputedMemberExpressionChain(expression.object);
    }
    var PlaceholderErrors = ParseErrorEnum`placeholders`({
      ClassNameIsRequired: "A class name is required.",
      UnexpectedSpace: "Unexpected space in placeholder."
    });
    var placeholders = (superClass) => class PlaceholdersParserMixin extends superClass {
      parsePlaceholder(expectedNode) {
        if (this.match(133)) {
          const node = this.startNode();
          this.next();
          this.assertNoSpace();
          node.name = super.parseIdentifier(true);
          this.assertNoSpace();
          this.expect(133);
          return this.finishPlaceholder(node, expectedNode);
        }
      }
      finishPlaceholder(node, expectedNode) {
        let placeholder = node;
        if (!placeholder.expectedNode || !placeholder.type) {
          placeholder = this.finishNode(placeholder, "Placeholder");
        }
        placeholder.expectedNode = expectedNode;
        return placeholder;
      }
      getTokenFromCode(code2) {
        if (code2 === 37 && this.input.charCodeAt(this.state.pos + 1) === 37) {
          this.finishOp(133, 2);
        } else {
          super.getTokenFromCode(code2);
        }
      }
      parseExprAtom(refExpressionErrors) {
        return this.parsePlaceholder("Expression") || super.parseExprAtom(refExpressionErrors);
      }
      parseIdentifier(liberal) {
        return this.parsePlaceholder("Identifier") || super.parseIdentifier(liberal);
      }
      checkReservedWord(word, startLoc, checkKeywords, isBinding) {
        if (word !== void 0) {
          super.checkReservedWord(word, startLoc, checkKeywords, isBinding);
        }
      }
      cloneIdentifier(node) {
        const cloned = super.cloneIdentifier(node);
        if (cloned.type === "Placeholder") {
          cloned.expectedNode = node.expectedNode;
        }
        return cloned;
      }
      cloneStringLiteral(node) {
        if (node.type === "Placeholder") {
          return this.cloneIdentifier(node);
        }
        return super.cloneStringLiteral(node);
      }
      parseBindingAtom() {
        return this.parsePlaceholder("Pattern") || super.parseBindingAtom();
      }
      isValidLVal(type, disallowCallExpression, isParenthesized, binding) {
        return type === "Placeholder" || super.isValidLVal(type, disallowCallExpression, isParenthesized, binding);
      }
      toAssignable(node, isLHS) {
        if (node && node.type === "Placeholder" && node.expectedNode === "Expression") {
          node.expectedNode = "Pattern";
        } else {
          super.toAssignable(node, isLHS);
        }
      }
      chStartsBindingIdentifier(ch, pos) {
        if (super.chStartsBindingIdentifier(ch, pos)) {
          return true;
        }
        const next = this.nextTokenStart();
        if (this.input.charCodeAt(next) === 37 && this.input.charCodeAt(next + 1) === 37) {
          return true;
        }
        return false;
      }
      verifyBreakContinue(node, isBreak) {
        var _node$label;
        if (((_node$label = node.label) == null ? void 0 : _node$label.type) === "Placeholder") return;
        super.verifyBreakContinue(node, isBreak);
      }
      parseExpressionStatement(node, expr) {
        var _expr$extra;
        if (expr.type !== "Placeholder" || (_expr$extra = expr.extra) != null && _expr$extra.parenthesized) {
          return super.parseExpressionStatement(node, expr);
        }
        if (this.match(14)) {
          const stmt = node;
          stmt.label = this.finishPlaceholder(expr, "Identifier");
          this.next();
          stmt.body = super.parseStatementOrSloppyAnnexBFunctionDeclaration();
          return this.finishNode(stmt, "LabeledStatement");
        }
        this.semicolon();
        const stmtPlaceholder = node;
        stmtPlaceholder.name = expr.name;
        return this.finishPlaceholder(stmtPlaceholder, "Statement");
      }
      parseBlock(allowDirectives, createNewLexicalScope, afterBlockParse) {
        return this.parsePlaceholder("BlockStatement") || super.parseBlock(allowDirectives, createNewLexicalScope, afterBlockParse);
      }
      parseFunctionId(requireId) {
        return this.parsePlaceholder("Identifier") || super.parseFunctionId(requireId);
      }
      parseClass(node, isStatement, optionalId) {
        const type = isStatement ? "ClassDeclaration" : "ClassExpression";
        this.next();
        const oldStrict = this.state.strict;
        const placeholder = this.parsePlaceholder("Identifier");
        if (placeholder) {
          if (this.match(81) || this.match(133) || this.match(5)) {
            node.id = placeholder;
          } else if (optionalId || !isStatement) {
            node.id = null;
            node.body = this.finishPlaceholder(placeholder, "ClassBody");
            return this.finishNode(node, type);
          } else {
            throw this.raise(PlaceholderErrors.ClassNameIsRequired, this.state.startLoc);
          }
        } else {
          this.parseClassId(node, isStatement, optionalId);
        }
        super.parseClassSuper(node);
        node.body = this.parsePlaceholder("ClassBody") || super.parseClassBody(!!node.superClass, oldStrict);
        return this.finishNode(node, type);
      }
      parseExport(node, decorators) {
        const placeholder = this.parsePlaceholder("Identifier");
        if (!placeholder) return super.parseExport(node, decorators);
        const node2 = node;
        if (!this.isContextual(98) && !this.match(12)) {
          node2.specifiers = [];
          node2.source = null;
          node2.declaration = this.finishPlaceholder(placeholder, "Declaration");
          return this.finishNode(node2, "ExportNamedDeclaration");
        }
        this.expectPlugin("exportDefaultFrom");
        const specifier = this.startNode();
        specifier.exported = placeholder;
        node2.specifiers = [this.finishNode(specifier, "ExportDefaultSpecifier")];
        return super.parseExport(node2, decorators);
      }
      isExportDefaultSpecifier() {
        if (this.match(65)) {
          const next = this.nextTokenStart();
          if (this.isUnparsedContextual(next, "from")) {
            if (this.input.startsWith(tokenLabelName(133), this.nextTokenStartSince(next + 4))) {
              return true;
            }
          }
        }
        return super.isExportDefaultSpecifier();
      }
      maybeParseExportDefaultSpecifier(node, maybeDefaultIdentifier) {
        var _specifiers;
        if ((_specifiers = node.specifiers) != null && _specifiers.length) {
          return true;
        }
        return super.maybeParseExportDefaultSpecifier(node, maybeDefaultIdentifier);
      }
      checkExport(node) {
        const {
          specifiers
        } = node;
        if (specifiers != null && specifiers.length) {
          node.specifiers = specifiers.filter((node2) => node2.exported.type === "Placeholder");
        }
        super.checkExport(node);
        node.specifiers = specifiers;
      }
      parseImport(node) {
        const placeholder = this.parsePlaceholder("Identifier");
        if (!placeholder) return super.parseImport(node);
        node.specifiers = [];
        if (!this.isContextual(98) && !this.match(12)) {
          node.source = this.finishPlaceholder(placeholder, "StringLiteral");
          this.semicolon();
          return this.finishNode(node, "ImportDeclaration");
        }
        const specifier = this.startNodeAtNode(placeholder);
        specifier.local = placeholder;
        node.specifiers.push(this.finishNode(specifier, "ImportDefaultSpecifier"));
        if (this.eat(12)) {
          const hasStarImport = this.maybeParseStarImportSpecifier(node);
          if (!hasStarImport) this.parseNamedImportSpecifiers(node);
        }
        this.expectContextual(98);
        node.source = this.parseImportSource();
        this.semicolon();
        return this.finishNode(node, "ImportDeclaration");
      }
      parseImportSource() {
        return this.parsePlaceholder("StringLiteral") || super.parseImportSource();
      }
      assertNoSpace() {
        if (this.state.start > this.offsetToSourcePos(this.state.lastTokEndLoc.index)) {
          this.raise(PlaceholderErrors.UnexpectedSpace, this.state.lastTokEndLoc);
        }
      }
    };
    var v8intrinsic = (superClass) => class V8IntrinsicMixin extends superClass {
      parseV8Intrinsic() {
        if (this.match(54)) {
          const v8IntrinsicStartLoc = this.state.startLoc;
          const node = this.startNode();
          this.next();
          if (tokenIsIdentifier(this.state.type)) {
            const name = this.parseIdentifierName();
            const identifier = this.createIdentifier(node, name);
            this.castNodeTo(identifier, "V8IntrinsicIdentifier");
            if (this.match(10)) {
              return identifier;
            }
          }
          this.unexpected(v8IntrinsicStartLoc);
        }
      }
      parseExprAtom(refExpressionErrors) {
        return this.parseV8Intrinsic() || super.parseExprAtom(refExpressionErrors);
      }
    };
    var PIPELINE_PROPOSALS = ["minimal", "fsharp", "hack", "smart"];
    var TOPIC_TOKENS = ["^^", "@@", "^", "%", "#"];
    function validatePlugins(pluginsMap) {
      if (pluginsMap.has("decorators")) {
        if (pluginsMap.has("decorators-legacy")) {
          throw new Error("Cannot use the decorators and decorators-legacy plugin together");
        }
        const decoratorsBeforeExport = pluginsMap.get("decorators").decoratorsBeforeExport;
        if (decoratorsBeforeExport != null && typeof decoratorsBeforeExport !== "boolean") {
          throw new Error("'decoratorsBeforeExport' must be a boolean, if specified.");
        }
        const allowCallParenthesized = pluginsMap.get("decorators").allowCallParenthesized;
        if (allowCallParenthesized != null && typeof allowCallParenthesized !== "boolean") {
          throw new Error("'allowCallParenthesized' must be a boolean.");
        }
      }
      if (pluginsMap.has("flow") && pluginsMap.has("typescript")) {
        throw new Error("Cannot combine flow and typescript plugins.");
      }
      if (pluginsMap.has("placeholders") && pluginsMap.has("v8intrinsic")) {
        throw new Error("Cannot combine placeholders and v8intrinsic plugins.");
      }
      if (pluginsMap.has("pipelineOperator")) {
        var _pluginsMap$get2;
        const proposal = pluginsMap.get("pipelineOperator").proposal;
        if (!PIPELINE_PROPOSALS.includes(proposal)) {
          const proposalList = PIPELINE_PROPOSALS.map((p) => `"${p}"`).join(", ");
          throw new Error(`"pipelineOperator" requires "proposal" option whose value must be one of: ${proposalList}.`);
        }
        if (proposal === "hack") {
          var _pluginsMap$get;
          if (pluginsMap.has("placeholders")) {
            throw new Error("Cannot combine placeholders plugin and Hack-style pipes.");
          }
          if (pluginsMap.has("v8intrinsic")) {
            throw new Error("Cannot combine v8intrinsic plugin and Hack-style pipes.");
          }
          const topicToken = pluginsMap.get("pipelineOperator").topicToken;
          if (!TOPIC_TOKENS.includes(topicToken)) {
            const tokenList = TOPIC_TOKENS.map((t) => `"${t}"`).join(", ");
            throw new Error(`"pipelineOperator" in "proposal": "hack" mode also requires a "topicToken" option whose value must be one of: ${tokenList}.`);
          }
          if (topicToken === "#" && ((_pluginsMap$get = pluginsMap.get("recordAndTuple")) == null ? void 0 : _pluginsMap$get.syntaxType) === "hash") {
            throw new Error(`Plugin conflict between \`["pipelineOperator", { proposal: "hack", topicToken: "#" }]\` and \`${JSON.stringify(["recordAndTuple", pluginsMap.get("recordAndTuple")])}\`.`);
          }
        } else if (proposal === "smart" && ((_pluginsMap$get2 = pluginsMap.get("recordAndTuple")) == null ? void 0 : _pluginsMap$get2.syntaxType) === "hash") {
          throw new Error(`Plugin conflict between \`["pipelineOperator", { proposal: "smart" }]\` and \`${JSON.stringify(["recordAndTuple", pluginsMap.get("recordAndTuple")])}\`.`);
        }
      }
      if (pluginsMap.has("moduleAttributes")) {
        if (pluginsMap.has("deprecatedImportAssert") || pluginsMap.has("importAssertions")) {
          throw new Error("Cannot combine importAssertions, deprecatedImportAssert and moduleAttributes plugins.");
        }
        const moduleAttributesVersionPluginOption = pluginsMap.get("moduleAttributes").version;
        if (moduleAttributesVersionPluginOption !== "may-2020") {
          throw new Error("The 'moduleAttributes' plugin requires a 'version' option, representing the last proposal update. Currently, the only supported value is 'may-2020'.");
        }
      }
      if (pluginsMap.has("importAssertions")) {
        if (pluginsMap.has("deprecatedImportAssert")) {
          throw new Error("Cannot combine importAssertions and deprecatedImportAssert plugins.");
        }
      }
      if (pluginsMap.has("deprecatedImportAssert")) ;
      else if (pluginsMap.has("importAttributes") && pluginsMap.get("importAttributes").deprecatedAssertSyntax) {
        pluginsMap.set("deprecatedImportAssert", {});
      }
      if (pluginsMap.has("recordAndTuple")) {
        const syntaxType = pluginsMap.get("recordAndTuple").syntaxType;
        if (syntaxType != null) {
          const RECORD_AND_TUPLE_SYNTAX_TYPES = ["hash", "bar"];
          if (!RECORD_AND_TUPLE_SYNTAX_TYPES.includes(syntaxType)) {
            throw new Error("The 'syntaxType' option of the 'recordAndTuple' plugin must be one of: " + RECORD_AND_TUPLE_SYNTAX_TYPES.map((p) => `'${p}'`).join(", "));
          }
        }
      }
      if (pluginsMap.has("asyncDoExpressions") && !pluginsMap.has("doExpressions")) {
        const error = new Error("'asyncDoExpressions' requires 'doExpressions', please add 'doExpressions' to parser plugins.");
        error.missingPlugins = "doExpressions";
        throw error;
      }
      if (pluginsMap.has("optionalChainingAssign") && pluginsMap.get("optionalChainingAssign").version !== "2023-07") {
        throw new Error("The 'optionalChainingAssign' plugin requires a 'version' option, representing the last proposal update. Currently, the only supported value is '2023-07'.");
      }
      if (pluginsMap.has("discardBinding") && pluginsMap.get("discardBinding").syntaxType !== "void") {
        throw new Error("The 'discardBinding' plugin requires a 'syntaxType' option. Currently the only supported value is 'void'.");
      }
    }
    var mixinPlugins = {
      estree,
      jsx,
      flow,
      typescript,
      v8intrinsic,
      placeholders
    };
    var mixinPluginNames = Object.keys(mixinPlugins);
    var ExpressionParser = class extends LValParser {
      checkProto(prop, isRecord, sawProto, refExpressionErrors) {
        if (prop.type === "SpreadElement" || this.isObjectMethod(prop) || prop.computed || prop.shorthand) {
          return sawProto;
        }
        const key = prop.key;
        const name = key.type === "Identifier" ? key.name : key.value;
        if (name === "__proto__") {
          if (isRecord) {
            this.raise(Errors.RecordNoProto, key);
            return true;
          }
          if (sawProto) {
            if (refExpressionErrors) {
              if (refExpressionErrors.doubleProtoLoc === null) {
                refExpressionErrors.doubleProtoLoc = key.loc.start;
              }
            } else {
              this.raise(Errors.DuplicateProto, key);
            }
          }
          return true;
        }
        return sawProto;
      }
      shouldExitDescending(expr, potentialArrowAt) {
        return expr.type === "ArrowFunctionExpression" && this.offsetToSourcePos(expr.start) === potentialArrowAt;
      }
      getExpression() {
        this.enterInitialScopes();
        this.nextToken();
        if (this.match(140)) {
          throw this.raise(Errors.ParseExpressionEmptyInput, this.state.startLoc);
        }
        const expr = this.parseExpression();
        if (!this.match(140)) {
          throw this.raise(Errors.ParseExpressionExpectsEOF, this.state.startLoc, {
            unexpected: this.input.codePointAt(this.state.start)
          });
        }
        this.finalizeRemainingComments();
        expr.comments = this.comments;
        expr.errors = this.state.errors;
        if (this.optionFlags & 256) {
          expr.tokens = this.tokens;
        }
        return expr;
      }
      parseExpression(disallowIn, refExpressionErrors) {
        if (disallowIn) {
          return this.disallowInAnd(() => this.parseExpressionBase(refExpressionErrors));
        }
        return this.allowInAnd(() => this.parseExpressionBase(refExpressionErrors));
      }
      parseExpressionBase(refExpressionErrors) {
        const startLoc = this.state.startLoc;
        const expr = this.parseMaybeAssign(refExpressionErrors);
        if (this.match(12)) {
          const node = this.startNodeAt(startLoc);
          node.expressions = [expr];
          while (this.eat(12)) {
            node.expressions.push(this.parseMaybeAssign(refExpressionErrors));
          }
          this.toReferencedList(node.expressions);
          return this.finishNode(node, "SequenceExpression");
        }
        return expr;
      }
      parseMaybeAssignDisallowIn(refExpressionErrors, afterLeftParse) {
        return this.disallowInAnd(() => this.parseMaybeAssign(refExpressionErrors, afterLeftParse));
      }
      parseMaybeAssignAllowIn(refExpressionErrors, afterLeftParse) {
        return this.allowInAnd(() => this.parseMaybeAssign(refExpressionErrors, afterLeftParse));
      }
      setOptionalParametersError(refExpressionErrors) {
        refExpressionErrors.optionalParametersLoc = this.state.startLoc;
      }
      parseMaybeAssign(refExpressionErrors, afterLeftParse) {
        const startLoc = this.state.startLoc;
        const isYield = this.isContextual(108);
        if (isYield) {
          if (this.prodParam.hasYield) {
            this.next();
            let left2 = this.parseYield(startLoc);
            if (afterLeftParse) {
              left2 = afterLeftParse.call(this, left2, startLoc);
            }
            return left2;
          }
        }
        let ownExpressionErrors;
        if (refExpressionErrors) {
          ownExpressionErrors = false;
        } else {
          refExpressionErrors = new ExpressionErrors();
          ownExpressionErrors = true;
        }
        const {
          type
        } = this.state;
        if (type === 10 || tokenIsIdentifier(type)) {
          this.state.potentialArrowAt = this.state.start;
        }
        let left = this.parseMaybeConditional(refExpressionErrors);
        if (afterLeftParse) {
          left = afterLeftParse.call(this, left, startLoc);
        }
        if (tokenIsAssignment(this.state.type)) {
          const node = this.startNodeAt(startLoc);
          const operator = this.state.value;
          node.operator = operator;
          if (this.match(29)) {
            this.toAssignable(left, true);
            node.left = left;
            const startIndex = startLoc.index;
            if (refExpressionErrors.doubleProtoLoc != null && refExpressionErrors.doubleProtoLoc.index >= startIndex) {
              refExpressionErrors.doubleProtoLoc = null;
            }
            if (refExpressionErrors.shorthandAssignLoc != null && refExpressionErrors.shorthandAssignLoc.index >= startIndex) {
              refExpressionErrors.shorthandAssignLoc = null;
            }
            if (refExpressionErrors.privateKeyLoc != null && refExpressionErrors.privateKeyLoc.index >= startIndex) {
              this.checkDestructuringPrivate(refExpressionErrors);
              refExpressionErrors.privateKeyLoc = null;
            }
            if (refExpressionErrors.voidPatternLoc != null && refExpressionErrors.voidPatternLoc.index >= startIndex) {
              refExpressionErrors.voidPatternLoc = null;
            }
          } else {
            node.left = left;
          }
          this.next();
          node.right = this.parseMaybeAssign();
          this.checkLVal(left, this.finishNode(node, "AssignmentExpression"), void 0, void 0, void 0, void 0, operator === "||=" || operator === "&&=" || operator === "??=");
          return node;
        } else if (ownExpressionErrors) {
          this.checkExpressionErrors(refExpressionErrors, true);
        }
        if (isYield) {
          const {
            type: type2
          } = this.state;
          const startsExpr2 = this.hasPlugin("v8intrinsic") ? tokenCanStartExpression(type2) : tokenCanStartExpression(type2) && !this.match(54);
          if (startsExpr2 && !this.isAmbiguousPrefixOrIdentifier()) {
            this.raiseOverwrite(Errors.YieldNotInGeneratorFunction, startLoc);
            return this.parseYield(startLoc);
          }
        }
        return left;
      }
      parseMaybeConditional(refExpressionErrors) {
        const startLoc = this.state.startLoc;
        const potentialArrowAt = this.state.potentialArrowAt;
        const expr = this.parseExprOps(refExpressionErrors);
        if (this.shouldExitDescending(expr, potentialArrowAt)) {
          return expr;
        }
        return this.parseConditional(expr, startLoc, refExpressionErrors);
      }
      parseConditional(expr, startLoc, refExpressionErrors) {
        if (this.eat(17)) {
          const node = this.startNodeAt(startLoc);
          node.test = expr;
          node.consequent = this.parseMaybeAssignAllowIn();
          this.expect(14);
          node.alternate = this.parseMaybeAssign();
          return this.finishNode(node, "ConditionalExpression");
        }
        return expr;
      }
      parseMaybeUnaryOrPrivate(refExpressionErrors) {
        return this.match(139) ? this.parsePrivateName() : this.parseMaybeUnary(refExpressionErrors);
      }
      parseExprOps(refExpressionErrors) {
        const startLoc = this.state.startLoc;
        const potentialArrowAt = this.state.potentialArrowAt;
        const expr = this.parseMaybeUnaryOrPrivate(refExpressionErrors);
        if (this.shouldExitDescending(expr, potentialArrowAt)) {
          return expr;
        }
        return this.parseExprOp(expr, startLoc, -1);
      }
      parseExprOp(left, leftStartLoc, minPrec) {
        if (this.isPrivateName(left)) {
          const value = this.getPrivateNameSV(left);
          if (minPrec >= tokenOperatorPrecedence(58) || !this.prodParam.hasIn || !this.match(58)) {
            this.raise(Errors.PrivateInExpectedIn, left, {
              identifierName: value
            });
          }
          this.classScope.usePrivateName(value, left.loc.start);
        }
        const op = this.state.type;
        if (tokenIsOperator(op) && (this.prodParam.hasIn || !this.match(58))) {
          let prec = tokenOperatorPrecedence(op);
          if (prec > minPrec) {
            if (op === 39) {
              this.expectPlugin("pipelineOperator");
              if (this.state.inFSharpPipelineDirectBody) {
                return left;
              }
              this.checkPipelineAtInfixOperator(left, leftStartLoc);
            }
            const node = this.startNodeAt(leftStartLoc);
            node.left = left;
            node.operator = this.state.value;
            const logical = op === 41 || op === 42;
            const coalesce = op === 40;
            if (coalesce) {
              prec = tokenOperatorPrecedence(42);
            }
            this.next();
            if (op === 39 && this.hasPlugin(["pipelineOperator", {
              proposal: "minimal"
            }])) {
              if (this.state.type === 96 && this.prodParam.hasAwait) {
                throw this.raise(Errors.UnexpectedAwaitAfterPipelineBody, this.state.startLoc);
              }
            }
            node.right = this.parseExprOpRightExpr(op, prec);
            const finishedNode = this.finishNode(node, logical || coalesce ? "LogicalExpression" : "BinaryExpression");
            const nextOp = this.state.type;
            if (coalesce && (nextOp === 41 || nextOp === 42) || logical && nextOp === 40) {
              throw this.raise(Errors.MixingCoalesceWithLogical, this.state.startLoc);
            }
            return this.parseExprOp(finishedNode, leftStartLoc, minPrec);
          }
        }
        return left;
      }
      parseExprOpRightExpr(op, prec) {
        const startLoc = this.state.startLoc;
        switch (op) {
          case 39:
            switch (this.getPluginOption("pipelineOperator", "proposal")) {
              case "hack":
                return this.withTopicBindingContext(() => {
                  return this.parseHackPipeBody();
                });
              case "fsharp":
                return this.withSoloAwaitPermittingContext(() => {
                  return this.parseFSharpPipelineBody(prec);
                });
            }
            if (this.getPluginOption("pipelineOperator", "proposal") === "smart") {
              return this.withTopicBindingContext(() => {
                if (this.prodParam.hasYield && this.isContextual(108)) {
                  throw this.raise(Errors.PipeBodyIsTighter, this.state.startLoc);
                }
                return this.parseSmartPipelineBodyInStyle(this.parseExprOpBaseRightExpr(op, prec), startLoc);
              });
            }
          default:
            return this.parseExprOpBaseRightExpr(op, prec);
        }
      }
      parseExprOpBaseRightExpr(op, prec) {
        const startLoc = this.state.startLoc;
        return this.parseExprOp(this.parseMaybeUnaryOrPrivate(), startLoc, tokenIsRightAssociative(op) ? prec - 1 : prec);
      }
      parseHackPipeBody() {
        var _body$extra;
        const {
          startLoc
        } = this.state;
        const body = this.parseMaybeAssign();
        const requiredParentheses = UnparenthesizedPipeBodyDescriptions.has(body.type);
        if (requiredParentheses && !((_body$extra = body.extra) != null && _body$extra.parenthesized)) {
          this.raise(Errors.PipeUnparenthesizedBody, startLoc, {
            type: body.type
          });
        }
        if (!this.topicReferenceWasUsedInCurrentContext()) {
          this.raise(Errors.PipeTopicUnused, startLoc);
        }
        return body;
      }
      checkExponentialAfterUnary(node) {
        if (this.match(57)) {
          this.raise(Errors.UnexpectedTokenUnaryExponentiation, node.argument);
        }
      }
      parseMaybeUnary(refExpressionErrors, sawUnary) {
        const startLoc = this.state.startLoc;
        const isAwait = this.isContextual(96);
        if (isAwait && this.recordAwaitIfAllowed()) {
          this.next();
          const expr2 = this.parseAwait(startLoc);
          if (!sawUnary) this.checkExponentialAfterUnary(expr2);
          return expr2;
        }
        const update = this.match(34);
        const node = this.startNode();
        if (tokenIsPrefix(this.state.type)) {
          node.operator = this.state.value;
          node.prefix = true;
          if (this.match(72)) {
            this.expectPlugin("throwExpressions");
          }
          const isDelete = this.match(89);
          this.next();
          node.argument = this.parseMaybeUnary(null, true);
          this.checkExpressionErrors(refExpressionErrors, true);
          if (this.state.strict && isDelete) {
            const arg = node.argument;
            if (arg.type === "Identifier") {
              this.raise(Errors.StrictDelete, node);
            } else if (this.hasPropertyAsPrivateName(arg)) {
              this.raise(Errors.DeletePrivateField, node);
            }
          }
          if (!update) {
            if (!sawUnary) {
              this.checkExponentialAfterUnary(node);
            }
            return this.finishNode(node, "UnaryExpression");
          }
        }
        const expr = this.parseUpdate(node, update, refExpressionErrors);
        if (isAwait) {
          const {
            type
          } = this.state;
          const startsExpr2 = this.hasPlugin("v8intrinsic") ? tokenCanStartExpression(type) : tokenCanStartExpression(type) && !this.match(54);
          if (startsExpr2 && !this.isAmbiguousPrefixOrIdentifier()) {
            this.raiseOverwrite(Errors.AwaitNotInAsyncContext, startLoc);
            return this.parseAwait(startLoc);
          }
        }
        return expr;
      }
      parseUpdate(node, update, refExpressionErrors) {
        if (update) {
          const updateExpressionNode = node;
          this.checkLVal(updateExpressionNode.argument, this.finishNode(updateExpressionNode, "UpdateExpression"));
          return node;
        }
        const startLoc = this.state.startLoc;
        let expr = this.parseExprSubscripts(refExpressionErrors);
        if (this.checkExpressionErrors(refExpressionErrors, false)) return expr;
        while (tokenIsPostfix(this.state.type) && !this.canInsertSemicolon()) {
          const node2 = this.startNodeAt(startLoc);
          node2.operator = this.state.value;
          node2.prefix = false;
          node2.argument = expr;
          this.next();
          this.checkLVal(expr, expr = this.finishNode(node2, "UpdateExpression"));
        }
        return expr;
      }
      parseExprSubscripts(refExpressionErrors) {
        const startLoc = this.state.startLoc;
        const potentialArrowAt = this.state.potentialArrowAt;
        const expr = this.parseExprAtom(refExpressionErrors);
        if (this.shouldExitDescending(expr, potentialArrowAt)) {
          return expr;
        }
        return this.parseSubscripts(expr, startLoc);
      }
      parseSubscripts(base, startLoc, noCalls) {
        const state = {
          optionalChainMember: false,
          maybeAsyncArrow: this.atPossibleAsyncArrow(base),
          stop: false
        };
        do {
          base = this.parseSubscript(base, startLoc, noCalls, state);
          state.maybeAsyncArrow = false;
        } while (!state.stop);
        return base;
      }
      parseSubscript(base, startLoc, noCalls, state) {
        const {
          type
        } = this.state;
        if (!noCalls && type === 15) {
          return this.parseBind(base, startLoc, state);
        } else if (tokenIsTemplate(type)) {
          return this.parseTaggedTemplateExpression(base, startLoc, state);
        }
        let optional = false;
        if (type === 18) {
          if (noCalls) {
            this.raise(Errors.OptionalChainingNoNew, this.state.startLoc);
            if (this.lookaheadCharCode() === 40) {
              return this.stopParseSubscript(base, state);
            }
          }
          state.optionalChainMember = optional = true;
          this.next();
        }
        if (!noCalls && this.match(10)) {
          return this.parseCoverCallAndAsyncArrowHead(base, startLoc, state, optional);
        } else {
          const computed = this.eat(0);
          if (computed || optional || this.eat(16)) {
            return this.parseMember(base, startLoc, state, computed, optional);
          } else {
            return this.stopParseSubscript(base, state);
          }
        }
      }
      stopParseSubscript(base, state) {
        state.stop = true;
        return base;
      }
      parseMember(base, startLoc, state, computed, optional) {
        const node = this.startNodeAt(startLoc);
        node.object = base;
        node.computed = computed;
        if (computed) {
          node.property = this.parseExpression();
          this.expect(3);
        } else if (this.match(139)) {
          if (base.type === "Super") {
            this.raise(Errors.SuperPrivateField, startLoc);
          }
          this.classScope.usePrivateName(this.state.value, this.state.startLoc);
          node.property = this.parsePrivateName();
        } else {
          node.property = this.parseIdentifier(true);
        }
        if (state.optionalChainMember) {
          node.optional = optional;
          return this.finishNode(node, "OptionalMemberExpression");
        } else {
          return this.finishNode(node, "MemberExpression");
        }
      }
      parseBind(base, startLoc, state) {
        const node = this.startNodeAt(startLoc);
        node.object = base;
        this.next();
        const isImport = this.match(83);
        const callee = this.parseNoCallExpr();
        if (callee.type === "Super" || isImport && callee.type === "ImportExpression" || callee.type === "Import") {
          throw this.raise(Errors.UnsupportedBindRHS, callee);
        }
        node.callee = callee;
        state.stop = true;
        return this.parseSubscripts(this.finishNode(node, "BindExpression"), startLoc, false);
      }
      parseCoverCallAndAsyncArrowHead(base, startLoc, state, optional) {
        const oldMaybeInArrowParameters = this.state.maybeInArrowParameters;
        let refExpressionErrors = null;
        this.state.maybeInArrowParameters = true;
        this.next();
        const node = this.startNodeAt(startLoc);
        node.callee = base;
        const {
          maybeAsyncArrow,
          optionalChainMember
        } = state;
        if (maybeAsyncArrow) {
          this.expressionScope.enter(newAsyncArrowScope());
          refExpressionErrors = new ExpressionErrors();
        }
        if (optionalChainMember) {
          node.optional = optional;
        }
        if (optional) {
          node.arguments = this.parseCallExpressionArguments();
        } else {
          node.arguments = this.parseCallExpressionArguments(base.type !== "Super", node, refExpressionErrors);
        }
        let finishedNode = this.finishCallExpression(node, optionalChainMember);
        if (maybeAsyncArrow && this.shouldParseAsyncArrow() && !optional) {
          state.stop = true;
          this.checkDestructuringPrivate(refExpressionErrors);
          this.expressionScope.validateAsPattern();
          this.expressionScope.exit();
          finishedNode = this.parseAsyncArrowFromCallExpression(this.startNodeAt(startLoc), finishedNode);
        } else {
          if (maybeAsyncArrow) {
            this.checkExpressionErrors(refExpressionErrors, true);
            this.expressionScope.exit();
          }
          this.toReferencedArguments(finishedNode);
        }
        this.state.maybeInArrowParameters = oldMaybeInArrowParameters;
        return finishedNode;
      }
      toReferencedArguments(node, isParenthesizedExpr) {
        this.toReferencedListDeep(node.arguments, isParenthesizedExpr);
      }
      parseTaggedTemplateExpression(base, startLoc, state) {
        const node = this.startNodeAt(startLoc);
        node.tag = base;
        node.quasi = this.parseTemplate(true);
        if (state.optionalChainMember) {
          this.raise(Errors.OptionalChainingNoTemplate, startLoc);
        }
        return this.finishNode(node, "TaggedTemplateExpression");
      }
      atPossibleAsyncArrow(base) {
        return base.type === "Identifier" && base.name === "async" && this.state.lastTokEndLoc.index === base.end && !this.canInsertSemicolon() && base.end - base.start === 5 && this.offsetToSourcePos(base.start) === this.state.potentialArrowAt;
      }
      finishCallExpression(node, optional) {
        if (node.callee.type === "Import") {
          if (node.arguments.length === 0 || node.arguments.length > 2) {
            this.raise(Errors.ImportCallArity, node);
          } else {
            for (const arg of node.arguments) {
              if (arg.type === "SpreadElement") {
                this.raise(Errors.ImportCallSpreadArgument, arg);
              }
            }
          }
        }
        return this.finishNode(node, optional ? "OptionalCallExpression" : "CallExpression");
      }
      parseCallExpressionArguments(allowPlaceholder, nodeForExtra, refExpressionErrors) {
        const elts = [];
        let first = true;
        const oldInFSharpPipelineDirectBody = this.state.inFSharpPipelineDirectBody;
        this.state.inFSharpPipelineDirectBody = false;
        while (!this.eat(11)) {
          if (first) {
            first = false;
          } else {
            this.expect(12);
            if (this.match(11)) {
              if (nodeForExtra) {
                this.addTrailingCommaExtraToNode(nodeForExtra);
              }
              this.next();
              break;
            }
          }
          elts.push(this.parseExprListItem(11, false, refExpressionErrors, allowPlaceholder));
        }
        this.state.inFSharpPipelineDirectBody = oldInFSharpPipelineDirectBody;
        return elts;
      }
      shouldParseAsyncArrow() {
        return this.match(19) && !this.canInsertSemicolon();
      }
      parseAsyncArrowFromCallExpression(node, call) {
        var _call$extra;
        this.resetPreviousNodeTrailingComments(call);
        this.expect(19);
        this.parseArrowExpression(node, call.arguments, true, (_call$extra = call.extra) == null ? void 0 : _call$extra.trailingCommaLoc);
        if (call.innerComments) {
          setInnerComments(node, call.innerComments);
        }
        if (call.callee.trailingComments) {
          setInnerComments(node, call.callee.trailingComments);
        }
        return node;
      }
      parseNoCallExpr() {
        const startLoc = this.state.startLoc;
        return this.parseSubscripts(this.parseExprAtom(), startLoc, true);
      }
      parseExprAtom(refExpressionErrors) {
        let node;
        let decorators = null;
        const {
          type
        } = this.state;
        switch (type) {
          case 79:
            return this.parseSuper();
          case 83:
            node = this.startNode();
            this.next();
            if (this.match(16)) {
              return this.parseImportMetaPropertyOrPhaseCall(node);
            }
            if (this.match(10)) {
              if (this.optionFlags & 512) {
                return this.parseImportCall(node);
              } else {
                return this.finishNode(node, "Import");
              }
            } else {
              this.raise(Errors.UnsupportedImport, this.state.lastTokStartLoc);
              return this.finishNode(node, "Import");
            }
          case 78:
            node = this.startNode();
            this.next();
            return this.finishNode(node, "ThisExpression");
          case 90: {
            return this.parseDo(this.startNode(), false);
          }
          case 56:
          case 31: {
            this.readRegexp();
            return this.parseRegExpLiteral(this.state.value);
          }
          case 135:
            return this.parseNumericLiteral(this.state.value);
          case 136:
            return this.parseBigIntLiteral(this.state.value);
          case 134:
            return this.parseStringLiteral(this.state.value);
          case 84:
            return this.parseNullLiteral();
          case 85:
            return this.parseBooleanLiteral(true);
          case 86:
            return this.parseBooleanLiteral(false);
          case 10: {
            const canBeArrow = this.state.potentialArrowAt === this.state.start;
            return this.parseParenAndDistinguishExpression(canBeArrow);
          }
          case 0: {
            return this.parseArrayLike(3, false, refExpressionErrors);
          }
          case 5: {
            return this.parseObjectLike(8, false, false, refExpressionErrors);
          }
          case 68:
            return this.parseFunctionOrFunctionSent();
          case 26:
            decorators = this.parseDecorators();
          case 80:
            return this.parseClass(this.maybeTakeDecorators(decorators, this.startNode()), false);
          case 77:
            return this.parseNewOrNewTarget();
          case 25:
          case 24:
            return this.parseTemplate(false);
          case 15: {
            node = this.startNode();
            this.next();
            node.object = null;
            const callee = node.callee = this.parseNoCallExpr();
            if (callee.type === "MemberExpression") {
              return this.finishNode(node, "BindExpression");
            } else {
              throw this.raise(Errors.UnsupportedBind, callee);
            }
          }
          case 139: {
            this.raise(Errors.PrivateInExpectedIn, this.state.startLoc, {
              identifierName: this.state.value
            });
            return this.parsePrivateName();
          }
          case 33: {
            return this.parseTopicReferenceThenEqualsSign(54, "%");
          }
          case 32: {
            return this.parseTopicReferenceThenEqualsSign(44, "^");
          }
          case 37:
          case 38: {
            return this.parseTopicReference("hack");
          }
          case 44:
          case 54:
          case 27: {
            const pipeProposal = this.getPluginOption("pipelineOperator", "proposal");
            if (pipeProposal) {
              return this.parseTopicReference(pipeProposal);
            }
            throw this.unexpected();
          }
          case 47: {
            const lookaheadCh = this.input.codePointAt(this.nextTokenStart());
            if (isIdentifierStart(lookaheadCh) || lookaheadCh === 62) {
              throw this.expectOnePlugin(["jsx", "flow", "typescript"]);
            }
            throw this.unexpected();
          }
          default:
            if (type === 137) {
              return this.parseDecimalLiteral(this.state.value);
            } else if (type === 2 || type === 1) {
              return this.parseArrayLike(this.state.type === 2 ? 4 : 3, true);
            } else if (type === 6 || type === 7) {
              return this.parseObjectLike(this.state.type === 6 ? 9 : 8, false, true);
            }
            if (tokenIsIdentifier(type)) {
              if (this.isContextual(127) && this.lookaheadInLineCharCode() === 123) {
                return this.parseModuleExpression();
              }
              const canBeArrow = this.state.potentialArrowAt === this.state.start;
              const containsEsc = this.state.containsEsc;
              const id = this.parseIdentifier();
              if (!containsEsc && id.name === "async" && !this.canInsertSemicolon()) {
                const {
                  type: type2
                } = this.state;
                if (type2 === 68) {
                  this.resetPreviousNodeTrailingComments(id);
                  this.next();
                  return this.parseAsyncFunctionExpression(this.startNodeAtNode(id));
                } else if (tokenIsIdentifier(type2)) {
                  if (canBeArrow && this.lookaheadCharCode() === 61) {
                    return this.parseAsyncArrowUnaryFunction(this.startNodeAtNode(id));
                  } else {
                    return id;
                  }
                } else if (type2 === 90) {
                  this.resetPreviousNodeTrailingComments(id);
                  return this.parseDo(this.startNodeAtNode(id), true);
                }
              }
              if (canBeArrow && this.match(19) && !this.canInsertSemicolon()) {
                this.next();
                return this.parseArrowExpression(this.startNodeAtNode(id), [id], false);
              }
              return id;
            } else {
              throw this.unexpected();
            }
        }
      }
      parseTopicReferenceThenEqualsSign(topicTokenType, topicTokenValue) {
        const pipeProposal = this.getPluginOption("pipelineOperator", "proposal");
        if (pipeProposal) {
          this.state.type = topicTokenType;
          this.state.value = topicTokenValue;
          this.state.pos--;
          this.state.end--;
          this.state.endLoc = createPositionWithColumnOffset(this.state.endLoc, -1);
          return this.parseTopicReference(pipeProposal);
        }
        throw this.unexpected();
      }
      parseTopicReference(pipeProposal) {
        const node = this.startNode();
        const startLoc = this.state.startLoc;
        const tokenType = this.state.type;
        this.next();
        return this.finishTopicReference(node, startLoc, pipeProposal, tokenType);
      }
      finishTopicReference(node, startLoc, pipeProposal, tokenType) {
        if (this.testTopicReferenceConfiguration(pipeProposal, startLoc, tokenType)) {
          if (pipeProposal === "hack") {
            if (!this.topicReferenceIsAllowedInCurrentContext()) {
              this.raise(Errors.PipeTopicUnbound, startLoc);
            }
            this.registerTopicReference();
            return this.finishNode(node, "TopicReference");
          } else {
            if (!this.topicReferenceIsAllowedInCurrentContext()) {
              this.raise(Errors.PrimaryTopicNotAllowed, startLoc);
            }
            this.registerTopicReference();
            return this.finishNode(node, "PipelinePrimaryTopicReference");
          }
        } else {
          throw this.raise(Errors.PipeTopicUnconfiguredToken, startLoc, {
            token: tokenLabelName(tokenType)
          });
        }
      }
      testTopicReferenceConfiguration(pipeProposal, startLoc, tokenType) {
        switch (pipeProposal) {
          case "hack": {
            return this.hasPlugin(["pipelineOperator", {
              topicToken: tokenLabelName(tokenType)
            }]);
          }
          case "smart":
            return tokenType === 27;
          default:
            throw this.raise(Errors.PipeTopicRequiresHackPipes, startLoc);
        }
      }
      parseAsyncArrowUnaryFunction(node) {
        this.prodParam.enter(functionFlags(true, this.prodParam.hasYield));
        const params = [this.parseIdentifier()];
        this.prodParam.exit();
        if (this.hasPrecedingLineBreak()) {
          this.raise(Errors.LineTerminatorBeforeArrow, this.state.curPosition());
        }
        this.expect(19);
        return this.parseArrowExpression(node, params, true);
      }
      parseDo(node, isAsync) {
        this.expectPlugin("doExpressions");
        if (isAsync) {
          this.expectPlugin("asyncDoExpressions");
        }
        node.async = isAsync;
        this.next();
        const oldLabels = this.state.labels;
        this.state.labels = [];
        if (isAsync) {
          this.prodParam.enter(2);
          node.body = this.parseBlock();
          this.prodParam.exit();
        } else {
          node.body = this.parseBlock();
        }
        this.state.labels = oldLabels;
        return this.finishNode(node, "DoExpression");
      }
      parseSuper() {
        const node = this.startNode();
        this.next();
        if (this.match(10) && !this.scope.allowDirectSuper) {
          if (!(this.optionFlags & 16)) {
            this.raise(Errors.SuperNotAllowed, node);
          }
        } else if (!this.scope.allowSuper) {
          if (!(this.optionFlags & 16)) {
            this.raise(Errors.UnexpectedSuper, node);
          }
        }
        if (!this.match(10) && !this.match(0) && !this.match(16)) {
          this.raise(Errors.UnsupportedSuper, node);
        }
        return this.finishNode(node, "Super");
      }
      parsePrivateName() {
        const node = this.startNode();
        const id = this.startNodeAt(createPositionWithColumnOffset(this.state.startLoc, 1));
        const name = this.state.value;
        this.next();
        node.id = this.createIdentifier(id, name);
        return this.finishNode(node, "PrivateName");
      }
      parseFunctionOrFunctionSent() {
        const node = this.startNode();
        this.next();
        if (this.prodParam.hasYield && this.match(16)) {
          const meta = this.createIdentifier(this.startNodeAtNode(node), "function");
          this.next();
          if (this.match(103)) {
            this.expectPlugin("functionSent");
          } else if (!this.hasPlugin("functionSent")) {
            this.unexpected();
          }
          return this.parseMetaProperty(node, meta, "sent");
        }
        return this.parseFunction(node);
      }
      parseMetaProperty(node, meta, propertyName) {
        node.meta = meta;
        const containsEsc = this.state.containsEsc;
        node.property = this.parseIdentifier(true);
        if (node.property.name !== propertyName || containsEsc) {
          this.raise(Errors.UnsupportedMetaProperty, node.property, {
            target: meta.name,
            onlyValidPropertyName: propertyName
          });
        }
        return this.finishNode(node, "MetaProperty");
      }
      parseImportMetaPropertyOrPhaseCall(node) {
        this.next();
        if (this.isContextual(105) || this.isContextual(97)) {
          const isSource = this.isContextual(105);
          this.expectPlugin(isSource ? "sourcePhaseImports" : "deferredImportEvaluation");
          this.next();
          node.phase = isSource ? "source" : "defer";
          return this.parseImportCall(node);
        } else {
          const id = this.createIdentifierAt(this.startNodeAtNode(node), "import", this.state.lastTokStartLoc);
          if (this.isContextual(101)) {
            if (!this.inModule) {
              this.raise(Errors.ImportMetaOutsideModule, id);
            }
            this.sawUnambiguousESM = true;
          }
          return this.parseMetaProperty(node, id, "meta");
        }
      }
      parseLiteralAtNode(value, type, node) {
        this.addExtra(node, "rawValue", value);
        this.addExtra(node, "raw", this.input.slice(this.offsetToSourcePos(node.start), this.state.end));
        node.value = value;
        this.next();
        return this.finishNode(node, type);
      }
      parseLiteral(value, type) {
        const node = this.startNode();
        return this.parseLiteralAtNode(value, type, node);
      }
      parseStringLiteral(value) {
        return this.parseLiteral(value, "StringLiteral");
      }
      parseNumericLiteral(value) {
        return this.parseLiteral(value, "NumericLiteral");
      }
      parseBigIntLiteral(value) {
        return this.parseLiteral(value, "BigIntLiteral");
      }
      parseDecimalLiteral(value) {
        return this.parseLiteral(value, "DecimalLiteral");
      }
      parseRegExpLiteral(value) {
        const node = this.startNode();
        this.addExtra(node, "raw", this.input.slice(this.offsetToSourcePos(node.start), this.state.end));
        node.pattern = value.pattern;
        node.flags = value.flags;
        this.next();
        return this.finishNode(node, "RegExpLiteral");
      }
      parseBooleanLiteral(value) {
        const node = this.startNode();
        node.value = value;
        this.next();
        return this.finishNode(node, "BooleanLiteral");
      }
      parseNullLiteral() {
        const node = this.startNode();
        this.next();
        return this.finishNode(node, "NullLiteral");
      }
      parseParenAndDistinguishExpression(canBeArrow) {
        const startLoc = this.state.startLoc;
        let val;
        this.next();
        this.expressionScope.enter(newArrowHeadScope());
        const oldMaybeInArrowParameters = this.state.maybeInArrowParameters;
        const oldInFSharpPipelineDirectBody = this.state.inFSharpPipelineDirectBody;
        this.state.maybeInArrowParameters = true;
        this.state.inFSharpPipelineDirectBody = false;
        const innerStartLoc = this.state.startLoc;
        const exprList = [];
        const refExpressionErrors = new ExpressionErrors();
        let first = true;
        let spreadStartLoc;
        let optionalCommaStartLoc;
        while (!this.match(11)) {
          if (first) {
            first = false;
          } else {
            this.expect(12, refExpressionErrors.optionalParametersLoc === null ? null : refExpressionErrors.optionalParametersLoc);
            if (this.match(11)) {
              optionalCommaStartLoc = this.state.startLoc;
              break;
            }
          }
          if (this.match(21)) {
            const spreadNodeStartLoc = this.state.startLoc;
            spreadStartLoc = this.state.startLoc;
            exprList.push(this.parseParenItem(this.parseRestBinding(), spreadNodeStartLoc));
            if (!this.checkCommaAfterRest(41)) {
              break;
            }
          } else {
            exprList.push(this.parseMaybeAssignAllowInOrVoidPattern(11, refExpressionErrors, this.parseParenItem));
          }
        }
        const innerEndLoc = this.state.lastTokEndLoc;
        this.expect(11);
        this.state.maybeInArrowParameters = oldMaybeInArrowParameters;
        this.state.inFSharpPipelineDirectBody = oldInFSharpPipelineDirectBody;
        let arrowNode = this.startNodeAt(startLoc);
        if (canBeArrow && this.shouldParseArrow(exprList) && (arrowNode = this.parseArrow(arrowNode))) {
          this.checkDestructuringPrivate(refExpressionErrors);
          this.expressionScope.validateAsPattern();
          this.expressionScope.exit();
          this.parseArrowExpression(arrowNode, exprList, false);
          return arrowNode;
        }
        this.expressionScope.exit();
        if (!exprList.length) {
          this.unexpected(this.state.lastTokStartLoc);
        }
        if (optionalCommaStartLoc) this.unexpected(optionalCommaStartLoc);
        if (spreadStartLoc) this.unexpected(spreadStartLoc);
        this.checkExpressionErrors(refExpressionErrors, true);
        this.toReferencedListDeep(exprList, true);
        if (exprList.length > 1) {
          val = this.startNodeAt(innerStartLoc);
          val.expressions = exprList;
          this.finishNode(val, "SequenceExpression");
          this.resetEndLocation(val, innerEndLoc);
        } else {
          val = exprList[0];
        }
        return this.wrapParenthesis(startLoc, val);
      }
      wrapParenthesis(startLoc, expression) {
        if (!(this.optionFlags & 1024)) {
          this.addExtra(expression, "parenthesized", true);
          this.addExtra(expression, "parenStart", startLoc.index);
          this.takeSurroundingComments(expression, startLoc.index, this.state.lastTokEndLoc.index);
          return expression;
        }
        const parenExpression = this.startNodeAt(startLoc);
        parenExpression.expression = expression;
        return this.finishNode(parenExpression, "ParenthesizedExpression");
      }
      shouldParseArrow(params) {
        return !this.canInsertSemicolon();
      }
      parseArrow(node) {
        if (this.eat(19)) {
          return node;
        }
      }
      parseParenItem(node, startLoc) {
        return node;
      }
      parseNewOrNewTarget() {
        const node = this.startNode();
        this.next();
        if (this.match(16)) {
          const meta = this.createIdentifier(this.startNodeAtNode(node), "new");
          this.next();
          const metaProp = this.parseMetaProperty(node, meta, "target");
          if (!this.scope.allowNewTarget) {
            this.raise(Errors.UnexpectedNewTarget, metaProp);
          }
          return metaProp;
        }
        return this.parseNew(node);
      }
      parseNew(node) {
        this.parseNewCallee(node);
        if (this.eat(10)) {
          const args = this.parseExprList(11);
          this.toReferencedList(args);
          node.arguments = args;
        } else {
          node.arguments = [];
        }
        return this.finishNode(node, "NewExpression");
      }
      parseNewCallee(node) {
        const isImport = this.match(83);
        const callee = this.parseNoCallExpr();
        node.callee = callee;
        if (isImport && callee.type === "ImportExpression" || callee.type === "Import") {
          this.raise(Errors.ImportCallNotNewExpression, callee);
        }
        if (callee.type === "Super") {
          this.raise(Errors.SuperCallNotNewExpression, callee);
        }
      }
      parseTemplateElement(isTagged) {
        const {
          start: start2,
          startLoc,
          end,
          value
        } = this.state;
        const elemStart = start2 + 1;
        const elem = this.startNodeAt(createPositionWithColumnOffset(startLoc, 1));
        if (value === null) {
          if (!isTagged) {
            this.raise(Errors.InvalidEscapeSequenceTemplate, createPositionWithColumnOffset(this.state.firstInvalidTemplateEscapePos, 1));
          }
        }
        const isTail = this.match(24);
        const endOffset = isTail ? -1 : -2;
        const elemEnd = end + endOffset;
        elem.value = {
          raw: this.input.slice(elemStart, elemEnd).replace(/\r\n?/g, "\n"),
          cooked: value === null ? null : value.slice(1, endOffset)
        };
        elem.tail = isTail;
        this.next();
        const finishedNode = this.finishNode(elem, "TemplateElement");
        this.resetEndLocation(finishedNode, createPositionWithColumnOffset(this.state.lastTokEndLoc, endOffset));
        return finishedNode;
      }
      parseTemplate(isTagged) {
        const node = this.startNode();
        let curElt = this.parseTemplateElement(isTagged);
        const quasis = [curElt];
        const substitutions = [];
        while (!curElt.tail) {
          substitutions.push(this.parseTemplateSubstitution());
          this.readTemplateContinuation();
          quasis.push(curElt = this.parseTemplateElement(isTagged));
        }
        node.expressions = substitutions;
        node.quasis = quasis;
        return this.finishNode(node, "TemplateLiteral");
      }
      parseTemplateSubstitution() {
        return this.parseExpression();
      }
      parseObjectLike(close2, isPattern, isRecord, refExpressionErrors) {
        if (isRecord) {
          this.expectPlugin("recordAndTuple");
        }
        const oldInFSharpPipelineDirectBody = this.state.inFSharpPipelineDirectBody;
        this.state.inFSharpPipelineDirectBody = false;
        let sawProto = false;
        let first = true;
        const node = this.startNode();
        node.properties = [];
        this.next();
        while (!this.match(close2)) {
          if (first) {
            first = false;
          } else {
            this.expect(12);
            if (this.match(close2)) {
              this.addTrailingCommaExtraToNode(node);
              break;
            }
          }
          let prop;
          if (isPattern) {
            prop = this.parseBindingProperty();
          } else {
            prop = this.parsePropertyDefinition(refExpressionErrors);
            sawProto = this.checkProto(prop, isRecord, sawProto, refExpressionErrors);
          }
          if (isRecord && !this.isObjectProperty(prop) && prop.type !== "SpreadElement") {
            this.raise(Errors.InvalidRecordProperty, prop);
          }
          if (prop.shorthand) {
            this.addExtra(prop, "shorthand", true);
          }
          node.properties.push(prop);
        }
        this.next();
        this.state.inFSharpPipelineDirectBody = oldInFSharpPipelineDirectBody;
        let type = "ObjectExpression";
        if (isPattern) {
          type = "ObjectPattern";
        } else if (isRecord) {
          type = "RecordExpression";
        }
        return this.finishNode(node, type);
      }
      addTrailingCommaExtraToNode(node) {
        this.addExtra(node, "trailingComma", this.state.lastTokStartLoc.index);
        this.addExtra(node, "trailingCommaLoc", this.state.lastTokStartLoc, false);
      }
      maybeAsyncOrAccessorProp(prop) {
        return !prop.computed && prop.key.type === "Identifier" && (this.isLiteralPropertyName() || this.match(0) || this.match(55));
      }
      parsePropertyDefinition(refExpressionErrors) {
        let decorators = [];
        if (this.match(26)) {
          if (this.hasPlugin("decorators")) {
            this.raise(Errors.UnsupportedPropertyDecorator, this.state.startLoc);
          }
          while (this.match(26)) {
            decorators.push(this.parseDecorator());
          }
        }
        const prop = this.startNode();
        let isAsync = false;
        let isAccessor = false;
        let startLoc;
        if (this.match(21)) {
          if (decorators.length) this.unexpected();
          return this.parseSpread();
        }
        if (decorators.length) {
          prop.decorators = decorators;
          decorators = [];
        }
        prop.method = false;
        if (refExpressionErrors) {
          startLoc = this.state.startLoc;
        }
        let isGenerator = this.eat(55);
        this.parsePropertyNamePrefixOperator(prop);
        const containsEsc = this.state.containsEsc;
        this.parsePropertyName(prop, refExpressionErrors);
        if (!isGenerator && !containsEsc && this.maybeAsyncOrAccessorProp(prop)) {
          const {
            key
          } = prop;
          const keyName3 = key.name;
          if (keyName3 === "async" && !this.hasPrecedingLineBreak()) {
            isAsync = true;
            this.resetPreviousNodeTrailingComments(key);
            isGenerator = this.eat(55);
            this.parsePropertyName(prop);
          }
          if (keyName3 === "get" || keyName3 === "set") {
            isAccessor = true;
            this.resetPreviousNodeTrailingComments(key);
            prop.kind = keyName3;
            if (this.match(55)) {
              isGenerator = true;
              this.raise(Errors.AccessorIsGenerator, this.state.curPosition(), {
                kind: keyName3
              });
              this.next();
            }
            this.parsePropertyName(prop);
          }
        }
        return this.parseObjPropValue(prop, startLoc, isGenerator, isAsync, false, isAccessor, refExpressionErrors);
      }
      getGetterSetterExpectedParamCount(method) {
        return method.kind === "get" ? 0 : 1;
      }
      getObjectOrClassMethodParams(method) {
        return method.params;
      }
      checkGetterSetterParams(method) {
        var _params;
        const paramCount = this.getGetterSetterExpectedParamCount(method);
        const params = this.getObjectOrClassMethodParams(method);
        if (params.length !== paramCount) {
          this.raise(method.kind === "get" ? Errors.BadGetterArity : Errors.BadSetterArity, method);
        }
        if (method.kind === "set" && ((_params = params[params.length - 1]) == null ? void 0 : _params.type) === "RestElement") {
          this.raise(Errors.BadSetterRestParameter, method);
        }
      }
      parseObjectMethod(prop, isGenerator, isAsync, isPattern, isAccessor) {
        if (isAccessor) {
          const finishedProp = this.parseMethod(prop, isGenerator, false, false, false, "ObjectMethod");
          this.checkGetterSetterParams(finishedProp);
          return finishedProp;
        }
        if (isAsync || isGenerator || this.match(10)) {
          if (isPattern) this.unexpected();
          prop.kind = "method";
          prop.method = true;
          return this.parseMethod(prop, isGenerator, isAsync, false, false, "ObjectMethod");
        }
      }
      parseObjectProperty(prop, startLoc, isPattern, refExpressionErrors) {
        prop.shorthand = false;
        if (this.eat(14)) {
          prop.value = isPattern ? this.parseMaybeDefault(this.state.startLoc) : this.parseMaybeAssignAllowInOrVoidPattern(8, refExpressionErrors);
          return this.finishObjectProperty(prop);
        }
        if (!prop.computed && prop.key.type === "Identifier") {
          this.checkReservedWord(prop.key.name, prop.key.loc.start, true, false);
          if (isPattern) {
            prop.value = this.parseMaybeDefault(startLoc, this.cloneIdentifier(prop.key));
          } else if (this.match(29)) {
            const shorthandAssignLoc = this.state.startLoc;
            if (refExpressionErrors != null) {
              if (refExpressionErrors.shorthandAssignLoc === null) {
                refExpressionErrors.shorthandAssignLoc = shorthandAssignLoc;
              }
            } else {
              this.raise(Errors.InvalidCoverInitializedName, shorthandAssignLoc);
            }
            prop.value = this.parseMaybeDefault(startLoc, this.cloneIdentifier(prop.key));
          } else {
            prop.value = this.cloneIdentifier(prop.key);
          }
          prop.shorthand = true;
          return this.finishObjectProperty(prop);
        }
      }
      finishObjectProperty(node) {
        return this.finishNode(node, "ObjectProperty");
      }
      parseObjPropValue(prop, startLoc, isGenerator, isAsync, isPattern, isAccessor, refExpressionErrors) {
        const node = this.parseObjectMethod(prop, isGenerator, isAsync, isPattern, isAccessor) || this.parseObjectProperty(prop, startLoc, isPattern, refExpressionErrors);
        if (!node) this.unexpected();
        return node;
      }
      parsePropertyName(prop, refExpressionErrors) {
        if (this.eat(0)) {
          prop.computed = true;
          prop.key = this.parseMaybeAssignAllowIn();
          this.expect(3);
        } else {
          const {
            type,
            value
          } = this.state;
          let key;
          if (tokenIsKeywordOrIdentifier(type)) {
            key = this.parseIdentifier(true);
          } else {
            switch (type) {
              case 135:
                key = this.parseNumericLiteral(value);
                break;
              case 134:
                key = this.parseStringLiteral(value);
                break;
              case 136:
                key = this.parseBigIntLiteral(value);
                break;
              case 139: {
                const privateKeyLoc = this.state.startLoc;
                if (refExpressionErrors != null) {
                  if (refExpressionErrors.privateKeyLoc === null) {
                    refExpressionErrors.privateKeyLoc = privateKeyLoc;
                  }
                } else {
                  this.raise(Errors.UnexpectedPrivateField, privateKeyLoc);
                }
                key = this.parsePrivateName();
                break;
              }
              default:
                if (type === 137) {
                  key = this.parseDecimalLiteral(value);
                  break;
                }
                this.unexpected();
            }
          }
          prop.key = key;
          if (type !== 139) {
            prop.computed = false;
          }
        }
      }
      initFunction(node, isAsync) {
        node.id = null;
        node.generator = false;
        node.async = isAsync;
      }
      parseMethod(node, isGenerator, isAsync, isConstructor, allowDirectSuper, type, inClassScope = false) {
        this.initFunction(node, isAsync);
        node.generator = isGenerator;
        this.scope.enter(514 | 16 | (inClassScope ? 576 : 0) | (allowDirectSuper ? 32 : 0));
        this.prodParam.enter(functionFlags(isAsync, node.generator));
        this.parseFunctionParams(node, isConstructor);
        const finishedNode = this.parseFunctionBodyAndFinish(node, type, true);
        this.prodParam.exit();
        this.scope.exit();
        return finishedNode;
      }
      parseArrayLike(close2, isTuple, refExpressionErrors) {
        if (isTuple) {
          this.expectPlugin("recordAndTuple");
        }
        const oldInFSharpPipelineDirectBody = this.state.inFSharpPipelineDirectBody;
        this.state.inFSharpPipelineDirectBody = false;
        const node = this.startNode();
        this.next();
        node.elements = this.parseExprList(close2, !isTuple, refExpressionErrors, node);
        this.state.inFSharpPipelineDirectBody = oldInFSharpPipelineDirectBody;
        return this.finishNode(node, isTuple ? "TupleExpression" : "ArrayExpression");
      }
      parseArrowExpression(node, params, isAsync, trailingCommaLoc) {
        this.scope.enter(514 | 4);
        let flags = functionFlags(isAsync, false);
        if (!this.match(5) && this.prodParam.hasIn) {
          flags |= 8;
        }
        this.prodParam.enter(flags);
        this.initFunction(node, isAsync);
        const oldMaybeInArrowParameters = this.state.maybeInArrowParameters;
        if (params) {
          this.state.maybeInArrowParameters = true;
          this.setArrowFunctionParameters(node, params, trailingCommaLoc);
        }
        this.state.maybeInArrowParameters = false;
        this.parseFunctionBody(node, true);
        this.prodParam.exit();
        this.scope.exit();
        this.state.maybeInArrowParameters = oldMaybeInArrowParameters;
        return this.finishNode(node, "ArrowFunctionExpression");
      }
      setArrowFunctionParameters(node, params, trailingCommaLoc) {
        this.toAssignableList(params, trailingCommaLoc, false);
        node.params = params;
      }
      parseFunctionBodyAndFinish(node, type, isMethod = false) {
        this.parseFunctionBody(node, false, isMethod);
        return this.finishNode(node, type);
      }
      parseFunctionBody(node, allowExpression, isMethod = false) {
        const isExpression = allowExpression && !this.match(5);
        this.expressionScope.enter(newExpressionScope());
        if (isExpression) {
          node.body = this.parseMaybeAssign();
          this.checkParams(node, false, allowExpression, false);
        } else {
          const oldStrict = this.state.strict;
          const oldLabels = this.state.labels;
          this.state.labels = [];
          this.prodParam.enter(this.prodParam.currentFlags() | 4);
          node.body = this.parseBlock(true, false, (hasStrictModeDirective) => {
            const nonSimple = !this.isSimpleParamList(node.params);
            if (hasStrictModeDirective && nonSimple) {
              this.raise(Errors.IllegalLanguageModeDirective, (node.kind === "method" || node.kind === "constructor") && !!node.key ? node.key.loc.end : node);
            }
            const strictModeChanged = !oldStrict && this.state.strict;
            this.checkParams(node, !this.state.strict && !allowExpression && !isMethod && !nonSimple, allowExpression, strictModeChanged);
            if (this.state.strict && node.id) {
              this.checkIdentifier(node.id, 65, strictModeChanged);
            }
          });
          this.prodParam.exit();
          this.state.labels = oldLabels;
        }
        this.expressionScope.exit();
      }
      isSimpleParameter(node) {
        return node.type === "Identifier";
      }
      isSimpleParamList(params) {
        for (let i = 0, len = params.length; i < len; i++) {
          if (!this.isSimpleParameter(params[i])) return false;
        }
        return true;
      }
      checkParams(node, allowDuplicates, isArrowFunction, strictModeChanged = true) {
        const checkClashes = !allowDuplicates && /* @__PURE__ */ new Set();
        const formalParameters = {
          type: "FormalParameters"
        };
        for (const param of node.params) {
          this.checkLVal(param, formalParameters, 5, checkClashes, strictModeChanged);
        }
      }
      parseExprList(close2, allowEmpty, refExpressionErrors, nodeForExtra) {
        const elts = [];
        let first = true;
        while (!this.eat(close2)) {
          if (first) {
            first = false;
          } else {
            this.expect(12);
            if (this.match(close2)) {
              if (nodeForExtra) {
                this.addTrailingCommaExtraToNode(nodeForExtra);
              }
              this.next();
              break;
            }
          }
          elts.push(this.parseExprListItem(close2, allowEmpty, refExpressionErrors));
        }
        return elts;
      }
      parseExprListItem(close2, allowEmpty, refExpressionErrors, allowPlaceholder) {
        let elt;
        if (this.match(12)) {
          if (!allowEmpty) {
            this.raise(Errors.UnexpectedToken, this.state.curPosition(), {
              unexpected: ","
            });
          }
          elt = null;
        } else if (this.match(21)) {
          const spreadNodeStartLoc = this.state.startLoc;
          elt = this.parseParenItem(this.parseSpread(refExpressionErrors), spreadNodeStartLoc);
        } else if (this.match(17)) {
          this.expectPlugin("partialApplication");
          if (!allowPlaceholder) {
            this.raise(Errors.UnexpectedArgumentPlaceholder, this.state.startLoc);
          }
          const node = this.startNode();
          this.next();
          elt = this.finishNode(node, "ArgumentPlaceholder");
        } else {
          elt = this.parseMaybeAssignAllowInOrVoidPattern(close2, refExpressionErrors, this.parseParenItem);
        }
        return elt;
      }
      parseIdentifier(liberal) {
        const node = this.startNode();
        const name = this.parseIdentifierName(liberal);
        return this.createIdentifier(node, name);
      }
      createIdentifier(node, name) {
        node.name = name;
        node.loc.identifierName = name;
        return this.finishNode(node, "Identifier");
      }
      createIdentifierAt(node, name, endLoc) {
        node.name = name;
        node.loc.identifierName = name;
        return this.finishNodeAt(node, "Identifier", endLoc);
      }
      parseIdentifierName(liberal) {
        let name;
        const {
          startLoc,
          type
        } = this.state;
        if (tokenIsKeywordOrIdentifier(type)) {
          name = this.state.value;
        } else {
          this.unexpected();
        }
        const tokenIsKeyword2 = tokenKeywordOrIdentifierIsKeyword(type);
        if (liberal) {
          if (tokenIsKeyword2) {
            this.replaceToken(132);
          }
        } else {
          this.checkReservedWord(name, startLoc, tokenIsKeyword2, false);
        }
        this.next();
        return name;
      }
      checkReservedWord(word, startLoc, checkKeywords, isBinding) {
        if (word.length > 10) {
          return;
        }
        if (!canBeReservedWord(word)) {
          return;
        }
        if (checkKeywords && isKeyword(word)) {
          this.raise(Errors.UnexpectedKeyword, startLoc, {
            keyword: word
          });
          return;
        }
        const reservedTest = !this.state.strict ? isReservedWord : isBinding ? isStrictBindReservedWord : isStrictReservedWord;
        if (reservedTest(word, this.inModule)) {
          this.raise(Errors.UnexpectedReservedWord, startLoc, {
            reservedWord: word
          });
          return;
        } else if (word === "yield") {
          if (this.prodParam.hasYield) {
            this.raise(Errors.YieldBindingIdentifier, startLoc);
            return;
          }
        } else if (word === "await") {
          if (this.prodParam.hasAwait) {
            this.raise(Errors.AwaitBindingIdentifier, startLoc);
            return;
          }
          if (this.scope.inStaticBlock) {
            this.raise(Errors.AwaitBindingIdentifierInStaticBlock, startLoc);
            return;
          }
          this.expressionScope.recordAsyncArrowParametersError(startLoc);
        } else if (word === "arguments") {
          if (this.scope.inClassAndNotInNonArrowFunction) {
            this.raise(Errors.ArgumentsInClass, startLoc);
            return;
          }
        }
      }
      recordAwaitIfAllowed() {
        const isAwaitAllowed = this.prodParam.hasAwait;
        if (isAwaitAllowed && !this.scope.inFunction) {
          this.state.hasTopLevelAwait = true;
        }
        return isAwaitAllowed;
      }
      parseAwait(startLoc) {
        const node = this.startNodeAt(startLoc);
        this.expressionScope.recordParameterInitializerError(Errors.AwaitExpressionFormalParameter, node);
        if (this.eat(55)) {
          this.raise(Errors.ObsoleteAwaitStar, node);
        }
        if (!this.scope.inFunction && !(this.optionFlags & 1)) {
          if (this.isAmbiguousPrefixOrIdentifier()) {
            this.ambiguousScriptDifferentAst = true;
          } else {
            this.sawUnambiguousESM = true;
          }
        }
        if (!this.state.soloAwait) {
          node.argument = this.parseMaybeUnary(null, true);
        }
        return this.finishNode(node, "AwaitExpression");
      }
      isAmbiguousPrefixOrIdentifier() {
        if (this.hasPrecedingLineBreak()) return true;
        const {
          type
        } = this.state;
        return type === 53 || type === 10 || type === 0 || tokenIsTemplate(type) || type === 102 && !this.state.containsEsc || type === 138 || type === 56 || this.hasPlugin("v8intrinsic") && type === 54;
      }
      parseYield(startLoc) {
        const node = this.startNodeAt(startLoc);
        this.expressionScope.recordParameterInitializerError(Errors.YieldInParameter, node);
        let delegating = false;
        let argument = null;
        if (!this.hasPrecedingLineBreak()) {
          delegating = this.eat(55);
          switch (this.state.type) {
            case 13:
            case 140:
            case 8:
            case 11:
            case 3:
            case 9:
            case 14:
            case 12:
              if (!delegating) break;
            default:
              argument = this.parseMaybeAssign();
          }
        }
        node.delegate = delegating;
        node.argument = argument;
        return this.finishNode(node, "YieldExpression");
      }
      parseImportCall(node) {
        this.next();
        node.source = this.parseMaybeAssignAllowIn();
        node.options = null;
        if (this.eat(12)) {
          if (!this.match(11)) {
            node.options = this.parseMaybeAssignAllowIn();
            if (this.eat(12)) {
              this.addTrailingCommaExtraToNode(node.options);
              if (!this.match(11)) {
                do {
                  this.parseMaybeAssignAllowIn();
                } while (this.eat(12) && !this.match(11));
                this.raise(Errors.ImportCallArity, node);
              }
            }
          } else {
            this.addTrailingCommaExtraToNode(node.source);
          }
        }
        this.expect(11);
        return this.finishNode(node, "ImportExpression");
      }
      checkPipelineAtInfixOperator(left, leftStartLoc) {
        if (this.hasPlugin(["pipelineOperator", {
          proposal: "smart"
        }])) {
          if (left.type === "SequenceExpression") {
            this.raise(Errors.PipelineHeadSequenceExpression, leftStartLoc);
          }
        }
      }
      parseSmartPipelineBodyInStyle(childExpr, startLoc) {
        if (this.isSimpleReference(childExpr)) {
          const bodyNode = this.startNodeAt(startLoc);
          bodyNode.callee = childExpr;
          return this.finishNode(bodyNode, "PipelineBareFunction");
        } else {
          const bodyNode = this.startNodeAt(startLoc);
          this.checkSmartPipeTopicBodyEarlyErrors(startLoc);
          bodyNode.expression = childExpr;
          return this.finishNode(bodyNode, "PipelineTopicExpression");
        }
      }
      isSimpleReference(expression) {
        switch (expression.type) {
          case "MemberExpression":
            return !expression.computed && this.isSimpleReference(expression.object);
          case "Identifier":
            return true;
          default:
            return false;
        }
      }
      checkSmartPipeTopicBodyEarlyErrors(startLoc) {
        if (this.match(19)) {
          throw this.raise(Errors.PipelineBodyNoArrow, this.state.startLoc);
        }
        if (!this.topicReferenceWasUsedInCurrentContext()) {
          this.raise(Errors.PipelineTopicUnused, startLoc);
        }
      }
      withTopicBindingContext(callback) {
        const outerContextTopicState = this.state.topicContext;
        this.state.topicContext = {
          maxNumOfResolvableTopics: 1,
          maxTopicIndex: null
        };
        try {
          return callback();
        } finally {
          this.state.topicContext = outerContextTopicState;
        }
      }
      withSmartMixTopicForbiddingContext(callback) {
        if (this.hasPlugin(["pipelineOperator", {
          proposal: "smart"
        }])) {
          const outerContextTopicState = this.state.topicContext;
          this.state.topicContext = {
            maxNumOfResolvableTopics: 0,
            maxTopicIndex: null
          };
          try {
            return callback();
          } finally {
            this.state.topicContext = outerContextTopicState;
          }
        } else {
          return callback();
        }
      }
      withSoloAwaitPermittingContext(callback) {
        const outerContextSoloAwaitState = this.state.soloAwait;
        this.state.soloAwait = true;
        try {
          return callback();
        } finally {
          this.state.soloAwait = outerContextSoloAwaitState;
        }
      }
      allowInAnd(callback) {
        const flags = this.prodParam.currentFlags();
        const prodParamToSet = 8 & ~flags;
        if (prodParamToSet) {
          this.prodParam.enter(flags | 8);
          try {
            return callback();
          } finally {
            this.prodParam.exit();
          }
        }
        return callback();
      }
      disallowInAnd(callback) {
        const flags = this.prodParam.currentFlags();
        const prodParamToClear = 8 & flags;
        if (prodParamToClear) {
          this.prodParam.enter(flags & ~8);
          try {
            return callback();
          } finally {
            this.prodParam.exit();
          }
        }
        return callback();
      }
      registerTopicReference() {
        this.state.topicContext.maxTopicIndex = 0;
      }
      topicReferenceIsAllowedInCurrentContext() {
        return this.state.topicContext.maxNumOfResolvableTopics >= 1;
      }
      topicReferenceWasUsedInCurrentContext() {
        return this.state.topicContext.maxTopicIndex != null && this.state.topicContext.maxTopicIndex >= 0;
      }
      parseFSharpPipelineBody(prec) {
        const startLoc = this.state.startLoc;
        this.state.potentialArrowAt = this.state.start;
        const oldInFSharpPipelineDirectBody = this.state.inFSharpPipelineDirectBody;
        this.state.inFSharpPipelineDirectBody = true;
        const ret = this.parseExprOp(this.parseMaybeUnaryOrPrivate(), startLoc, prec);
        this.state.inFSharpPipelineDirectBody = oldInFSharpPipelineDirectBody;
        return ret;
      }
      parseModuleExpression() {
        this.expectPlugin("moduleBlocks");
        const node = this.startNode();
        this.next();
        if (!this.match(5)) {
          this.unexpected(null, 5);
        }
        const program = this.startNodeAt(this.state.endLoc);
        this.next();
        const revertScopes = this.initializeScopes(true);
        this.enterInitialScopes();
        try {
          node.body = this.parseProgram(program, 8, "module");
        } finally {
          revertScopes();
        }
        return this.finishNode(node, "ModuleExpression");
      }
      parseVoidPattern(refExpressionErrors) {
        this.expectPlugin("discardBinding");
        const node = this.startNode();
        if (refExpressionErrors != null) {
          refExpressionErrors.voidPatternLoc = this.state.startLoc;
        }
        this.next();
        return this.finishNode(node, "VoidPattern");
      }
      parseMaybeAssignAllowInOrVoidPattern(close2, refExpressionErrors, afterLeftParse) {
        if (refExpressionErrors != null && this.match(88)) {
          const nextCode = this.lookaheadCharCode();
          if (nextCode === 44 || nextCode === (close2 === 3 ? 93 : close2 === 8 ? 125 : 41) || nextCode === 61) {
            return this.parseMaybeDefault(this.state.startLoc, this.parseVoidPattern(refExpressionErrors));
          }
        }
        return this.parseMaybeAssignAllowIn(refExpressionErrors, afterLeftParse);
      }
      parsePropertyNamePrefixOperator(prop) {
      }
    };
    var loopLabel = {
      kind: 1
    };
    var switchLabel = {
      kind: 2
    };
    var loneSurrogate = /[\uD800-\uDFFF]/u;
    var keywordRelationalOperator = /in(?:stanceof)?/y;
    function babel7CompatTokens(tokens, input, startIndex) {
      for (let i = 0; i < tokens.length; i++) {
        const token = tokens[i];
        const {
          type
        } = token;
        if (typeof type === "number") {
          if (type === 139) {
            const {
              loc,
              start: start2,
              value,
              end
            } = token;
            const hashEndPos = start2 + 1;
            const hashEndLoc = createPositionWithColumnOffset(loc.start, 1);
            tokens.splice(i, 1, new Token({
              type: getExportedToken(27),
              value: "#",
              start: start2,
              end: hashEndPos,
              startLoc: loc.start,
              endLoc: hashEndLoc
            }), new Token({
              type: getExportedToken(132),
              value,
              start: hashEndPos,
              end,
              startLoc: hashEndLoc,
              endLoc: loc.end
            }));
            i++;
            continue;
          }
          if (tokenIsTemplate(type)) {
            const {
              loc,
              start: start2,
              value,
              end
            } = token;
            const backquoteEnd = start2 + 1;
            const backquoteEndLoc = createPositionWithColumnOffset(loc.start, 1);
            let startToken;
            if (input.charCodeAt(start2 - startIndex) === 96) {
              startToken = new Token({
                type: getExportedToken(22),
                value: "`",
                start: start2,
                end: backquoteEnd,
                startLoc: loc.start,
                endLoc: backquoteEndLoc
              });
            } else {
              startToken = new Token({
                type: getExportedToken(8),
                value: "}",
                start: start2,
                end: backquoteEnd,
                startLoc: loc.start,
                endLoc: backquoteEndLoc
              });
            }
            let templateValue, templateElementEnd, templateElementEndLoc, endToken;
            if (type === 24) {
              templateElementEnd = end - 1;
              templateElementEndLoc = createPositionWithColumnOffset(loc.end, -1);
              templateValue = value === null ? null : value.slice(1, -1);
              endToken = new Token({
                type: getExportedToken(22),
                value: "`",
                start: templateElementEnd,
                end,
                startLoc: templateElementEndLoc,
                endLoc: loc.end
              });
            } else {
              templateElementEnd = end - 2;
              templateElementEndLoc = createPositionWithColumnOffset(loc.end, -2);
              templateValue = value === null ? null : value.slice(1, -2);
              endToken = new Token({
                type: getExportedToken(23),
                value: "${",
                start: templateElementEnd,
                end,
                startLoc: templateElementEndLoc,
                endLoc: loc.end
              });
            }
            tokens.splice(i, 1, startToken, new Token({
              type: getExportedToken(20),
              value: templateValue,
              start: backquoteEnd,
              end: templateElementEnd,
              startLoc: backquoteEndLoc,
              endLoc: templateElementEndLoc
            }), endToken);
            i += 2;
            continue;
          }
          token.type = getExportedToken(type);
        }
      }
      return tokens;
    }
    var StatementParser = class extends ExpressionParser {
      parseTopLevel(file, program) {
        file.program = this.parseProgram(program, 140, this.options.sourceType === "module" ? "module" : "script");
        file.comments = this.comments;
        if (this.optionFlags & 256) {
          file.tokens = babel7CompatTokens(this.tokens, this.input, this.startIndex);
        }
        return this.finishNode(file, "File");
      }
      parseProgram(program, end, sourceType) {
        program.sourceType = sourceType;
        program.interpreter = this.parseInterpreterDirective();
        this.parseBlockBody(program, true, true, end);
        if (this.inModule) {
          if (!(this.optionFlags & 64) && this.scope.undefinedExports.size > 0) {
            for (const [localName, at] of Array.from(this.scope.undefinedExports)) {
              this.raise(Errors.ModuleExportUndefined, at, {
                localName
              });
            }
          }
          this.addExtra(program, "topLevelAwait", this.state.hasTopLevelAwait);
        }
        let finishedProgram;
        if (end === 140) {
          finishedProgram = this.finishNode(program, "Program");
        } else {
          finishedProgram = this.finishNodeAt(program, "Program", createPositionWithColumnOffset(this.state.startLoc, -1));
        }
        return finishedProgram;
      }
      stmtToDirective(stmt) {
        const directive = this.castNodeTo(stmt, "Directive");
        const directiveLiteral = this.castNodeTo(stmt.expression, "DirectiveLiteral");
        const expressionValue = directiveLiteral.value;
        const raw = this.input.slice(this.offsetToSourcePos(directiveLiteral.start), this.offsetToSourcePos(directiveLiteral.end));
        const val = directiveLiteral.value = raw.slice(1, -1);
        this.addExtra(directiveLiteral, "raw", raw);
        this.addExtra(directiveLiteral, "rawValue", val);
        this.addExtra(directiveLiteral, "expressionValue", expressionValue);
        directive.value = directiveLiteral;
        delete stmt.expression;
        return directive;
      }
      parseInterpreterDirective() {
        if (!this.match(28)) {
          return null;
        }
        const node = this.startNode();
        node.value = this.state.value;
        this.next();
        return this.finishNode(node, "InterpreterDirective");
      }
      isLet() {
        if (!this.isContextual(100)) {
          return false;
        }
        return this.hasFollowingBindingAtom();
      }
      isUsing() {
        if (!this.isContextual(107)) {
          return false;
        }
        return this.nextTokenIsIdentifierOnSameLine();
      }
      isForUsing() {
        if (!this.isContextual(107)) {
          return false;
        }
        const next = this.nextTokenInLineStart();
        const nextCh = this.codePointAtPos(next);
        if (this.isUnparsedContextual(next, "of")) {
          const nextCharAfterOf = this.lookaheadCharCodeSince(next + 2);
          if (nextCharAfterOf !== 61 && nextCharAfterOf !== 58 && nextCharAfterOf !== 59) {
            return false;
          }
        }
        if (this.chStartsBindingIdentifier(nextCh, next) || this.isUnparsedContextual(next, "void")) {
          return true;
        }
        return false;
      }
      nextTokenIsIdentifierOnSameLine() {
        const next = this.nextTokenInLineStart();
        const nextCh = this.codePointAtPos(next);
        return this.chStartsBindingIdentifier(nextCh, next);
      }
      isAwaitUsing() {
        if (!this.isContextual(96)) {
          return false;
        }
        let next = this.nextTokenInLineStart();
        if (this.isUnparsedContextual(next, "using")) {
          next = this.nextTokenInLineStartSince(next + 5);
          const nextCh = this.codePointAtPos(next);
          if (this.chStartsBindingIdentifier(nextCh, next)) {
            return true;
          }
        }
        return false;
      }
      chStartsBindingIdentifier(ch, pos) {
        if (isIdentifierStart(ch)) {
          keywordRelationalOperator.lastIndex = pos;
          if (keywordRelationalOperator.test(this.input)) {
            const endCh = this.codePointAtPos(keywordRelationalOperator.lastIndex);
            if (!isIdentifierChar(endCh) && endCh !== 92) {
              return false;
            }
          }
          return true;
        } else if (ch === 92) {
          return true;
        } else {
          return false;
        }
      }
      chStartsBindingPattern(ch) {
        return ch === 91 || ch === 123;
      }
      hasFollowingBindingAtom() {
        const next = this.nextTokenStart();
        const nextCh = this.codePointAtPos(next);
        return this.chStartsBindingPattern(nextCh) || this.chStartsBindingIdentifier(nextCh, next);
      }
      hasInLineFollowingBindingIdentifierOrBrace() {
        const next = this.nextTokenInLineStart();
        const nextCh = this.codePointAtPos(next);
        return nextCh === 123 || this.chStartsBindingIdentifier(nextCh, next);
      }
      allowsUsing() {
        return (this.scope.inModule || !this.scope.inTopLevel) && !this.scope.inBareCaseStatement;
      }
      parseModuleItem() {
        return this.parseStatementLike(1 | 2 | 4 | 8);
      }
      parseStatementListItem() {
        return this.parseStatementLike(2 | 4 | (!this.options.annexB || this.state.strict ? 0 : 8));
      }
      parseStatementOrSloppyAnnexBFunctionDeclaration(allowLabeledFunction = false) {
        let flags = 0;
        if (this.options.annexB && !this.state.strict) {
          flags |= 4;
          if (allowLabeledFunction) {
            flags |= 8;
          }
        }
        return this.parseStatementLike(flags);
      }
      parseStatement() {
        return this.parseStatementLike(0);
      }
      parseStatementLike(flags) {
        let decorators = null;
        if (this.match(26)) {
          decorators = this.parseDecorators(true);
        }
        return this.parseStatementContent(flags, decorators);
      }
      parseStatementContent(flags, decorators) {
        const startType = this.state.type;
        const node = this.startNode();
        const allowDeclaration = !!(flags & 2);
        const allowFunctionDeclaration = !!(flags & 4);
        const topLevel = flags & 1;
        switch (startType) {
          case 60:
            return this.parseBreakContinueStatement(node, true);
          case 63:
            return this.parseBreakContinueStatement(node, false);
          case 64:
            return this.parseDebuggerStatement(node);
          case 90:
            return this.parseDoWhileStatement(node);
          case 91:
            return this.parseForStatement(node);
          case 68:
            if (this.lookaheadCharCode() === 46) break;
            if (!allowFunctionDeclaration) {
              this.raise(this.state.strict ? Errors.StrictFunction : this.options.annexB ? Errors.SloppyFunctionAnnexB : Errors.SloppyFunction, this.state.startLoc);
            }
            return this.parseFunctionStatement(node, false, !allowDeclaration && allowFunctionDeclaration);
          case 80:
            if (!allowDeclaration) this.unexpected();
            return this.parseClass(this.maybeTakeDecorators(decorators, node), true);
          case 69:
            return this.parseIfStatement(node);
          case 70:
            return this.parseReturnStatement(node);
          case 71:
            return this.parseSwitchStatement(node);
          case 72:
            return this.parseThrowStatement(node);
          case 73:
            return this.parseTryStatement(node);
          case 96:
            if (this.isAwaitUsing()) {
              if (!this.allowsUsing()) {
                this.raise(Errors.UnexpectedUsingDeclaration, node);
              } else if (!allowDeclaration) {
                this.raise(Errors.UnexpectedLexicalDeclaration, node);
              } else if (!this.recordAwaitIfAllowed()) {
                this.raise(Errors.AwaitUsingNotInAsyncContext, node);
              }
              this.next();
              return this.parseVarStatement(node, "await using");
            }
            break;
          case 107:
            if (this.state.containsEsc || !this.hasInLineFollowingBindingIdentifierOrBrace()) {
              break;
            }
            if (!this.allowsUsing()) {
              this.raise(Errors.UnexpectedUsingDeclaration, this.state.startLoc);
            } else if (!allowDeclaration) {
              this.raise(Errors.UnexpectedLexicalDeclaration, this.state.startLoc);
            }
            return this.parseVarStatement(node, "using");
          case 100: {
            if (this.state.containsEsc) {
              break;
            }
            const next = this.nextTokenStart();
            const nextCh = this.codePointAtPos(next);
            if (nextCh !== 91) {
              if (!allowDeclaration && this.hasFollowingLineBreak()) break;
              if (!this.chStartsBindingIdentifier(nextCh, next) && nextCh !== 123) {
                break;
              }
            }
          }
          case 75: {
            if (!allowDeclaration) {
              this.raise(Errors.UnexpectedLexicalDeclaration, this.state.startLoc);
            }
          }
          case 74: {
            const kind = this.state.value;
            return this.parseVarStatement(node, kind);
          }
          case 92:
            return this.parseWhileStatement(node);
          case 76:
            return this.parseWithStatement(node);
          case 5:
            return this.parseBlock();
          case 13:
            return this.parseEmptyStatement(node);
          case 83: {
            const nextTokenCharCode = this.lookaheadCharCode();
            if (nextTokenCharCode === 40 || nextTokenCharCode === 46) {
              break;
            }
          }
          case 82: {
            if (!(this.optionFlags & 8) && !topLevel) {
              this.raise(Errors.UnexpectedImportExport, this.state.startLoc);
            }
            this.next();
            let result;
            if (startType === 83) {
              result = this.parseImport(node);
            } else {
              result = this.parseExport(node, decorators);
            }
            this.assertModuleNodeAllowed(result);
            return result;
          }
          default: {
            if (this.isAsyncFunction()) {
              if (!allowDeclaration) {
                this.raise(Errors.AsyncFunctionInSingleStatementContext, this.state.startLoc);
              }
              this.next();
              return this.parseFunctionStatement(node, true, !allowDeclaration && allowFunctionDeclaration);
            }
          }
        }
        const maybeName = this.state.value;
        const expr = this.parseExpression();
        if (tokenIsIdentifier(startType) && expr.type === "Identifier" && this.eat(14)) {
          return this.parseLabeledStatement(node, maybeName, expr, flags);
        } else {
          return this.parseExpressionStatement(node, expr, decorators);
        }
      }
      assertModuleNodeAllowed(node) {
        if (!(this.optionFlags & 8) && !this.inModule) {
          this.raise(Errors.ImportOutsideModule, node);
        }
      }
      decoratorsEnabledBeforeExport() {
        if (this.hasPlugin("decorators-legacy")) return true;
        return this.hasPlugin("decorators") && this.getPluginOption("decorators", "decoratorsBeforeExport") !== false;
      }
      maybeTakeDecorators(maybeDecorators, classNode, exportNode) {
        if (maybeDecorators) {
          var _classNode$decorators;
          if ((_classNode$decorators = classNode.decorators) != null && _classNode$decorators.length) {
            if (typeof this.getPluginOption("decorators", "decoratorsBeforeExport") !== "boolean") {
              this.raise(Errors.DecoratorsBeforeAfterExport, classNode.decorators[0]);
            }
            classNode.decorators.unshift(...maybeDecorators);
          } else {
            classNode.decorators = maybeDecorators;
          }
          this.resetStartLocationFromNode(classNode, maybeDecorators[0]);
          if (exportNode) this.resetStartLocationFromNode(exportNode, classNode);
        }
        return classNode;
      }
      canHaveLeadingDecorator() {
        return this.match(80);
      }
      parseDecorators(allowExport) {
        const decorators = [];
        do {
          decorators.push(this.parseDecorator());
        } while (this.match(26));
        if (this.match(82)) {
          if (!allowExport) {
            this.unexpected();
          }
          if (!this.decoratorsEnabledBeforeExport()) {
            this.raise(Errors.DecoratorExportClass, this.state.startLoc);
          }
        } else if (!this.canHaveLeadingDecorator()) {
          throw this.raise(Errors.UnexpectedLeadingDecorator, this.state.startLoc);
        }
        return decorators;
      }
      parseDecorator() {
        this.expectOnePlugin(["decorators", "decorators-legacy"]);
        const node = this.startNode();
        this.next();
        if (this.hasPlugin("decorators")) {
          const startLoc = this.state.startLoc;
          let expr;
          if (this.match(10)) {
            const startLoc2 = this.state.startLoc;
            this.next();
            expr = this.parseExpression();
            this.expect(11);
            expr = this.wrapParenthesis(startLoc2, expr);
            const paramsStartLoc = this.state.startLoc;
            node.expression = this.parseMaybeDecoratorArguments(expr, startLoc2);
            if (this.getPluginOption("decorators", "allowCallParenthesized") === false && node.expression !== expr) {
              this.raise(Errors.DecoratorArgumentsOutsideParentheses, paramsStartLoc);
            }
          } else {
            expr = this.parseIdentifier(false);
            while (this.eat(16)) {
              const node2 = this.startNodeAt(startLoc);
              node2.object = expr;
              if (this.match(139)) {
                this.classScope.usePrivateName(this.state.value, this.state.startLoc);
                node2.property = this.parsePrivateName();
              } else {
                node2.property = this.parseIdentifier(true);
              }
              node2.computed = false;
              expr = this.finishNode(node2, "MemberExpression");
            }
            node.expression = this.parseMaybeDecoratorArguments(expr, startLoc);
          }
        } else {
          node.expression = this.parseExprSubscripts();
        }
        return this.finishNode(node, "Decorator");
      }
      parseMaybeDecoratorArguments(expr, startLoc) {
        if (this.eat(10)) {
          const node = this.startNodeAt(startLoc);
          node.callee = expr;
          node.arguments = this.parseCallExpressionArguments();
          this.toReferencedList(node.arguments);
          return this.finishNode(node, "CallExpression");
        }
        return expr;
      }
      parseBreakContinueStatement(node, isBreak) {
        this.next();
        if (this.isLineTerminator()) {
          node.label = null;
        } else {
          node.label = this.parseIdentifier();
          this.semicolon();
        }
        this.verifyBreakContinue(node, isBreak);
        return this.finishNode(node, isBreak ? "BreakStatement" : "ContinueStatement");
      }
      verifyBreakContinue(node, isBreak) {
        let i;
        for (i = 0; i < this.state.labels.length; ++i) {
          const lab = this.state.labels[i];
          if (node.label == null || lab.name === node.label.name) {
            if (lab.kind != null && (isBreak || lab.kind === 1)) {
              break;
            }
            if (node.label && isBreak) break;
          }
        }
        if (i === this.state.labels.length) {
          const type = isBreak ? "BreakStatement" : "ContinueStatement";
          this.raise(Errors.IllegalBreakContinue, node, {
            type
          });
        }
      }
      parseDebuggerStatement(node) {
        this.next();
        this.semicolon();
        return this.finishNode(node, "DebuggerStatement");
      }
      parseHeaderExpression() {
        this.expect(10);
        const val = this.parseExpression();
        this.expect(11);
        return val;
      }
      parseDoWhileStatement(node) {
        this.next();
        this.state.labels.push(loopLabel);
        node.body = this.withSmartMixTopicForbiddingContext(() => this.parseStatement());
        this.state.labels.pop();
        this.expect(92);
        node.test = this.parseHeaderExpression();
        this.eat(13);
        return this.finishNode(node, "DoWhileStatement");
      }
      parseForStatement(node) {
        this.next();
        this.state.labels.push(loopLabel);
        let awaitAt = null;
        if (this.isContextual(96) && this.recordAwaitIfAllowed()) {
          awaitAt = this.state.startLoc;
          this.next();
        }
        this.scope.enter(0);
        this.expect(10);
        if (this.match(13)) {
          if (awaitAt !== null) {
            this.unexpected(awaitAt);
          }
          return this.parseFor(node, null);
        }
        const startsWithLet = this.isContextual(100);
        {
          const startsWithAwaitUsing = this.isAwaitUsing();
          const starsWithUsingDeclaration = startsWithAwaitUsing || this.isForUsing();
          const isLetOrUsing = startsWithLet && this.hasFollowingBindingAtom() || starsWithUsingDeclaration;
          if (this.match(74) || this.match(75) || isLetOrUsing) {
            const initNode = this.startNode();
            let kind;
            if (startsWithAwaitUsing) {
              kind = "await using";
              if (!this.recordAwaitIfAllowed()) {
                this.raise(Errors.AwaitUsingNotInAsyncContext, this.state.startLoc);
              }
              this.next();
            } else {
              kind = this.state.value;
            }
            this.next();
            this.parseVar(initNode, true, kind);
            const init2 = this.finishNode(initNode, "VariableDeclaration");
            const isForIn = this.match(58);
            if (isForIn && starsWithUsingDeclaration) {
              this.raise(Errors.ForInUsing, init2);
            }
            if ((isForIn || this.isContextual(102)) && init2.declarations.length === 1) {
              return this.parseForIn(node, init2, awaitAt);
            }
            if (awaitAt !== null) {
              this.unexpected(awaitAt);
            }
            return this.parseFor(node, init2);
          }
        }
        const startsWithAsync = this.isContextual(95);
        const refExpressionErrors = new ExpressionErrors();
        const init = this.parseExpression(true, refExpressionErrors);
        const isForOf = this.isContextual(102);
        if (isForOf) {
          if (startsWithLet) {
            this.raise(Errors.ForOfLet, init);
          }
          if (awaitAt === null && startsWithAsync && init.type === "Identifier") {
            this.raise(Errors.ForOfAsync, init);
          }
        }
        if (isForOf || this.match(58)) {
          this.checkDestructuringPrivate(refExpressionErrors);
          this.toAssignable(init, true);
          const type = isForOf ? "ForOfStatement" : "ForInStatement";
          this.checkLVal(init, {
            type
          });
          return this.parseForIn(node, init, awaitAt);
        } else {
          this.checkExpressionErrors(refExpressionErrors, true);
        }
        if (awaitAt !== null) {
          this.unexpected(awaitAt);
        }
        return this.parseFor(node, init);
      }
      parseFunctionStatement(node, isAsync, isHangingDeclaration) {
        this.next();
        return this.parseFunction(node, 1 | (isHangingDeclaration ? 2 : 0) | (isAsync ? 8 : 0));
      }
      parseIfStatement(node) {
        this.next();
        node.test = this.parseHeaderExpression();
        node.consequent = this.parseStatementOrSloppyAnnexBFunctionDeclaration();
        node.alternate = this.eat(66) ? this.parseStatementOrSloppyAnnexBFunctionDeclaration() : null;
        return this.finishNode(node, "IfStatement");
      }
      parseReturnStatement(node) {
        if (!this.prodParam.hasReturn) {
          this.raise(Errors.IllegalReturn, this.state.startLoc);
        }
        this.next();
        if (this.isLineTerminator()) {
          node.argument = null;
        } else {
          node.argument = this.parseExpression();
          this.semicolon();
        }
        return this.finishNode(node, "ReturnStatement");
      }
      parseSwitchStatement(node) {
        this.next();
        node.discriminant = this.parseHeaderExpression();
        const cases = node.cases = [];
        this.expect(5);
        this.state.labels.push(switchLabel);
        this.scope.enter(256);
        let cur;
        for (let sawDefault; !this.match(8); ) {
          if (this.match(61) || this.match(65)) {
            const isCase = this.match(61);
            if (cur) this.finishNode(cur, "SwitchCase");
            cases.push(cur = this.startNode());
            cur.consequent = [];
            this.next();
            if (isCase) {
              cur.test = this.parseExpression();
            } else {
              if (sawDefault) {
                this.raise(Errors.MultipleDefaultsInSwitch, this.state.lastTokStartLoc);
              }
              sawDefault = true;
              cur.test = null;
            }
            this.expect(14);
          } else {
            if (cur) {
              cur.consequent.push(this.parseStatementListItem());
            } else {
              this.unexpected();
            }
          }
        }
        this.scope.exit();
        if (cur) this.finishNode(cur, "SwitchCase");
        this.next();
        this.state.labels.pop();
        return this.finishNode(node, "SwitchStatement");
      }
      parseThrowStatement(node) {
        this.next();
        if (this.hasPrecedingLineBreak()) {
          this.raise(Errors.NewlineAfterThrow, this.state.lastTokEndLoc);
        }
        node.argument = this.parseExpression();
        this.semicolon();
        return this.finishNode(node, "ThrowStatement");
      }
      parseCatchClauseParam() {
        const param = this.parseBindingAtom();
        this.scope.enter(this.options.annexB && param.type === "Identifier" ? 8 : 0);
        this.checkLVal(param, {
          type: "CatchClause"
        }, 9);
        return param;
      }
      parseTryStatement(node) {
        this.next();
        node.block = this.parseBlock();
        node.handler = null;
        if (this.match(62)) {
          const clause = this.startNode();
          this.next();
          if (this.match(10)) {
            this.expect(10);
            clause.param = this.parseCatchClauseParam();
            this.expect(11);
          } else {
            clause.param = null;
            this.scope.enter(0);
          }
          clause.body = this.withSmartMixTopicForbiddingContext(() => this.parseBlock(false, false));
          this.scope.exit();
          node.handler = this.finishNode(clause, "CatchClause");
        }
        node.finalizer = this.eat(67) ? this.parseBlock() : null;
        if (!node.handler && !node.finalizer) {
          this.raise(Errors.NoCatchOrFinally, node);
        }
        return this.finishNode(node, "TryStatement");
      }
      parseVarStatement(node, kind, allowMissingInitializer = false) {
        this.next();
        this.parseVar(node, false, kind, allowMissingInitializer);
        this.semicolon();
        return this.finishNode(node, "VariableDeclaration");
      }
      parseWhileStatement(node) {
        this.next();
        node.test = this.parseHeaderExpression();
        this.state.labels.push(loopLabel);
        node.body = this.withSmartMixTopicForbiddingContext(() => this.parseStatement());
        this.state.labels.pop();
        return this.finishNode(node, "WhileStatement");
      }
      parseWithStatement(node) {
        if (this.state.strict) {
          this.raise(Errors.StrictWith, this.state.startLoc);
        }
        this.next();
        node.object = this.parseHeaderExpression();
        node.body = this.withSmartMixTopicForbiddingContext(() => this.parseStatement());
        return this.finishNode(node, "WithStatement");
      }
      parseEmptyStatement(node) {
        this.next();
        return this.finishNode(node, "EmptyStatement");
      }
      parseLabeledStatement(node, maybeName, expr, flags) {
        for (const label of this.state.labels) {
          if (label.name === maybeName) {
            this.raise(Errors.LabelRedeclaration, expr, {
              labelName: maybeName
            });
          }
        }
        const kind = tokenIsLoop(this.state.type) ? 1 : this.match(71) ? 2 : null;
        for (let i = this.state.labels.length - 1; i >= 0; i--) {
          const label = this.state.labels[i];
          if (label.statementStart === node.start) {
            label.statementStart = this.sourceToOffsetPos(this.state.start);
            label.kind = kind;
          } else {
            break;
          }
        }
        this.state.labels.push({
          name: maybeName,
          kind,
          statementStart: this.sourceToOffsetPos(this.state.start)
        });
        node.body = flags & 8 ? this.parseStatementOrSloppyAnnexBFunctionDeclaration(true) : this.parseStatement();
        this.state.labels.pop();
        node.label = expr;
        return this.finishNode(node, "LabeledStatement");
      }
      parseExpressionStatement(node, expr, decorators) {
        node.expression = expr;
        this.semicolon();
        return this.finishNode(node, "ExpressionStatement");
      }
      parseBlock(allowDirectives = false, createNewLexicalScope = true, afterBlockParse) {
        const node = this.startNode();
        if (allowDirectives) {
          this.state.strictErrors.clear();
        }
        this.expect(5);
        if (createNewLexicalScope) {
          this.scope.enter(0);
        }
        this.parseBlockBody(node, allowDirectives, false, 8, afterBlockParse);
        if (createNewLexicalScope) {
          this.scope.exit();
        }
        return this.finishNode(node, "BlockStatement");
      }
      isValidDirective(stmt) {
        return stmt.type === "ExpressionStatement" && stmt.expression.type === "StringLiteral" && !stmt.expression.extra.parenthesized;
      }
      parseBlockBody(node, allowDirectives, topLevel, end, afterBlockParse) {
        const body = node.body = [];
        const directives = node.directives = [];
        this.parseBlockOrModuleBlockBody(body, allowDirectives ? directives : void 0, topLevel, end, afterBlockParse);
      }
      parseBlockOrModuleBlockBody(body, directives, topLevel, end, afterBlockParse) {
        const oldStrict = this.state.strict;
        let hasStrictModeDirective = false;
        let parsedNonDirective = false;
        while (!this.match(end)) {
          const stmt = topLevel ? this.parseModuleItem() : this.parseStatementListItem();
          if (directives && !parsedNonDirective) {
            if (this.isValidDirective(stmt)) {
              const directive = this.stmtToDirective(stmt);
              directives.push(directive);
              if (!hasStrictModeDirective && directive.value.value === "use strict") {
                hasStrictModeDirective = true;
                this.setStrict(true);
              }
              continue;
            }
            parsedNonDirective = true;
            this.state.strictErrors.clear();
          }
          body.push(stmt);
        }
        afterBlockParse == null || afterBlockParse.call(this, hasStrictModeDirective);
        if (!oldStrict) {
          this.setStrict(false);
        }
        this.next();
      }
      parseFor(node, init) {
        node.init = init;
        this.semicolon(false);
        node.test = this.match(13) ? null : this.parseExpression();
        this.semicolon(false);
        node.update = this.match(11) ? null : this.parseExpression();
        this.expect(11);
        node.body = this.withSmartMixTopicForbiddingContext(() => this.parseStatement());
        this.scope.exit();
        this.state.labels.pop();
        return this.finishNode(node, "ForStatement");
      }
      parseForIn(node, init, awaitAt) {
        const isForIn = this.match(58);
        this.next();
        if (isForIn) {
          if (awaitAt !== null) this.unexpected(awaitAt);
        } else {
          node.await = awaitAt !== null;
        }
        if (init.type === "VariableDeclaration" && init.declarations[0].init != null && (!isForIn || !this.options.annexB || this.state.strict || init.kind !== "var" || init.declarations[0].id.type !== "Identifier")) {
          this.raise(Errors.ForInOfLoopInitializer, init, {
            type: isForIn ? "ForInStatement" : "ForOfStatement"
          });
        }
        if (init.type === "AssignmentPattern") {
          this.raise(Errors.InvalidLhs, init, {
            ancestor: {
              type: "ForStatement"
            }
          });
        }
        node.left = init;
        node.right = isForIn ? this.parseExpression() : this.parseMaybeAssignAllowIn();
        this.expect(11);
        node.body = this.withSmartMixTopicForbiddingContext(() => this.parseStatement());
        this.scope.exit();
        this.state.labels.pop();
        return this.finishNode(node, isForIn ? "ForInStatement" : "ForOfStatement");
      }
      parseVar(node, isFor, kind, allowMissingInitializer = false) {
        const declarations = node.declarations = [];
        node.kind = kind;
        for (; ; ) {
          const decl = this.startNode();
          this.parseVarId(decl, kind);
          decl.init = !this.eat(29) ? null : isFor ? this.parseMaybeAssignDisallowIn() : this.parseMaybeAssignAllowIn();
          if (decl.init === null && !allowMissingInitializer) {
            if (decl.id.type !== "Identifier" && !(isFor && (this.match(58) || this.isContextual(102)))) {
              this.raise(Errors.DeclarationMissingInitializer, this.state.lastTokEndLoc, {
                kind: "destructuring"
              });
            } else if ((kind === "const" || kind === "using" || kind === "await using") && !(this.match(58) || this.isContextual(102))) {
              this.raise(Errors.DeclarationMissingInitializer, this.state.lastTokEndLoc, {
                kind
              });
            }
          }
          declarations.push(this.finishNode(decl, "VariableDeclarator"));
          if (!this.eat(12)) break;
        }
        return node;
      }
      parseVarId(decl, kind) {
        const id = this.parseBindingAtom();
        if (kind === "using" || kind === "await using") {
          if (id.type === "ArrayPattern" || id.type === "ObjectPattern") {
            this.raise(Errors.UsingDeclarationHasBindingPattern, id.loc.start);
          }
        } else {
          if (id.type === "VoidPattern") {
            this.raise(Errors.UnexpectedVoidPattern, id.loc.start);
          }
        }
        this.checkLVal(id, {
          type: "VariableDeclarator"
        }, kind === "var" ? 5 : 8201);
        decl.id = id;
      }
      parseAsyncFunctionExpression(node) {
        return this.parseFunction(node, 8);
      }
      parseFunction(node, flags = 0) {
        const hangingDeclaration = flags & 2;
        const isDeclaration = !!(flags & 1);
        const requireId = isDeclaration && !(flags & 4);
        const isAsync = !!(flags & 8);
        this.initFunction(node, isAsync);
        if (this.match(55)) {
          if (hangingDeclaration) {
            this.raise(Errors.GeneratorInSingleStatementContext, this.state.startLoc);
          }
          this.next();
          node.generator = true;
        }
        if (isDeclaration) {
          node.id = this.parseFunctionId(requireId);
        }
        const oldMaybeInArrowParameters = this.state.maybeInArrowParameters;
        this.state.maybeInArrowParameters = false;
        this.scope.enter(514);
        this.prodParam.enter(functionFlags(isAsync, node.generator));
        if (!isDeclaration) {
          node.id = this.parseFunctionId();
        }
        this.parseFunctionParams(node, false);
        this.withSmartMixTopicForbiddingContext(() => {
          this.parseFunctionBodyAndFinish(node, isDeclaration ? "FunctionDeclaration" : "FunctionExpression");
        });
        this.prodParam.exit();
        this.scope.exit();
        if (isDeclaration && !hangingDeclaration) {
          this.registerFunctionStatementId(node);
        }
        this.state.maybeInArrowParameters = oldMaybeInArrowParameters;
        return node;
      }
      parseFunctionId(requireId) {
        return requireId || tokenIsIdentifier(this.state.type) ? this.parseIdentifier() : null;
      }
      parseFunctionParams(node, isConstructor) {
        this.expect(10);
        this.expressionScope.enter(newParameterDeclarationScope());
        node.params = this.parseBindingList(11, 41, 2 | (isConstructor ? 4 : 0));
        this.expressionScope.exit();
      }
      registerFunctionStatementId(node) {
        if (!node.id) return;
        this.scope.declareName(node.id.name, !this.options.annexB || this.state.strict || node.generator || node.async ? this.scope.treatFunctionsAsVar ? 5 : 8201 : 17, node.id.loc.start);
      }
      parseClass(node, isStatement, optionalId) {
        this.next();
        const oldStrict = this.state.strict;
        this.state.strict = true;
        this.parseClassId(node, isStatement, optionalId);
        this.parseClassSuper(node);
        node.body = this.parseClassBody(!!node.superClass, oldStrict);
        return this.finishNode(node, isStatement ? "ClassDeclaration" : "ClassExpression");
      }
      isClassProperty() {
        return this.match(29) || this.match(13) || this.match(8);
      }
      isClassMethod() {
        return this.match(10);
      }
      nameIsConstructor(key) {
        return key.type === "Identifier" && key.name === "constructor" || key.type === "StringLiteral" && key.value === "constructor";
      }
      isNonstaticConstructor(method) {
        return !method.computed && !method.static && this.nameIsConstructor(method.key);
      }
      parseClassBody(hadSuperClass, oldStrict) {
        this.classScope.enter();
        const state = {
          hadConstructor: false,
          hadSuperClass
        };
        let decorators = [];
        const classBody = this.startNode();
        classBody.body = [];
        this.expect(5);
        this.withSmartMixTopicForbiddingContext(() => {
          while (!this.match(8)) {
            if (this.eat(13)) {
              if (decorators.length > 0) {
                throw this.raise(Errors.DecoratorSemicolon, this.state.lastTokEndLoc);
              }
              continue;
            }
            if (this.match(26)) {
              decorators.push(this.parseDecorator());
              continue;
            }
            const member = this.startNode();
            if (decorators.length) {
              member.decorators = decorators;
              this.resetStartLocationFromNode(member, decorators[0]);
              decorators = [];
            }
            this.parseClassMember(classBody, member, state);
            if (member.kind === "constructor" && member.decorators && member.decorators.length > 0) {
              this.raise(Errors.DecoratorConstructor, member);
            }
          }
        });
        this.state.strict = oldStrict;
        this.next();
        if (decorators.length) {
          throw this.raise(Errors.TrailingDecorator, this.state.startLoc);
        }
        this.classScope.exit();
        return this.finishNode(classBody, "ClassBody");
      }
      parseClassMemberFromModifier(classBody, member) {
        const key = this.parseIdentifier(true);
        if (this.isClassMethod()) {
          const method = member;
          method.kind = "method";
          method.computed = false;
          method.key = key;
          method.static = false;
          this.pushClassMethod(classBody, method, false, false, false, false);
          return true;
        } else if (this.isClassProperty()) {
          const prop = member;
          prop.computed = false;
          prop.key = key;
          prop.static = false;
          classBody.body.push(this.parseClassProperty(prop));
          return true;
        }
        this.resetPreviousNodeTrailingComments(key);
        return false;
      }
      parseClassMember(classBody, member, state) {
        const isStatic = this.isContextual(106);
        if (isStatic) {
          if (this.parseClassMemberFromModifier(classBody, member)) {
            return;
          }
          if (this.eat(5)) {
            this.parseClassStaticBlock(classBody, member);
            return;
          }
        }
        this.parseClassMemberWithIsStatic(classBody, member, state, isStatic);
      }
      parseClassMemberWithIsStatic(classBody, member, state, isStatic) {
        const publicMethod = member;
        const privateMethod = member;
        const publicProp = member;
        const privateProp = member;
        const accessorProp = member;
        const method = publicMethod;
        const publicMember = publicMethod;
        member.static = isStatic;
        this.parsePropertyNamePrefixOperator(member);
        if (this.eat(55)) {
          method.kind = "method";
          const isPrivateName = this.match(139);
          this.parseClassElementName(method);
          this.parsePostMemberNameModifiers(method);
          if (isPrivateName) {
            this.pushClassPrivateMethod(classBody, privateMethod, true, false);
            return;
          }
          if (this.isNonstaticConstructor(publicMethod)) {
            this.raise(Errors.ConstructorIsGenerator, publicMethod.key);
          }
          this.pushClassMethod(classBody, publicMethod, true, false, false, false);
          return;
        }
        const isContextual = !this.state.containsEsc && tokenIsIdentifier(this.state.type);
        const key = this.parseClassElementName(member);
        const maybeContextualKw = isContextual ? key.name : null;
        const isPrivate = this.isPrivateName(key);
        const maybeQuestionTokenStartLoc = this.state.startLoc;
        this.parsePostMemberNameModifiers(publicMember);
        if (this.isClassMethod()) {
          method.kind = "method";
          if (isPrivate) {
            this.pushClassPrivateMethod(classBody, privateMethod, false, false);
            return;
          }
          const isConstructor = this.isNonstaticConstructor(publicMethod);
          let allowsDirectSuper = false;
          if (isConstructor) {
            publicMethod.kind = "constructor";
            if (state.hadConstructor && !this.hasPlugin("typescript")) {
              this.raise(Errors.DuplicateConstructor, key);
            }
            if (isConstructor && this.hasPlugin("typescript") && member.override) {
              this.raise(Errors.OverrideOnConstructor, key);
            }
            state.hadConstructor = true;
            allowsDirectSuper = state.hadSuperClass;
          }
          this.pushClassMethod(classBody, publicMethod, false, false, isConstructor, allowsDirectSuper);
        } else if (this.isClassProperty()) {
          if (isPrivate) {
            this.pushClassPrivateProperty(classBody, privateProp);
          } else {
            this.pushClassProperty(classBody, publicProp);
          }
        } else if (maybeContextualKw === "async" && !this.isLineTerminator()) {
          this.resetPreviousNodeTrailingComments(key);
          const isGenerator = this.eat(55);
          if (publicMember.optional) {
            this.unexpected(maybeQuestionTokenStartLoc);
          }
          method.kind = "method";
          const isPrivate2 = this.match(139);
          this.parseClassElementName(method);
          this.parsePostMemberNameModifiers(publicMember);
          if (isPrivate2) {
            this.pushClassPrivateMethod(classBody, privateMethod, isGenerator, true);
          } else {
            if (this.isNonstaticConstructor(publicMethod)) {
              this.raise(Errors.ConstructorIsAsync, publicMethod.key);
            }
            this.pushClassMethod(classBody, publicMethod, isGenerator, true, false, false);
          }
        } else if ((maybeContextualKw === "get" || maybeContextualKw === "set") && !(this.match(55) && this.isLineTerminator())) {
          this.resetPreviousNodeTrailingComments(key);
          method.kind = maybeContextualKw;
          const isPrivate2 = this.match(139);
          this.parseClassElementName(publicMethod);
          if (isPrivate2) {
            this.pushClassPrivateMethod(classBody, privateMethod, false, false);
          } else {
            if (this.isNonstaticConstructor(publicMethod)) {
              this.raise(Errors.ConstructorIsAccessor, publicMethod.key);
            }
            this.pushClassMethod(classBody, publicMethod, false, false, false, false);
          }
          this.checkGetterSetterParams(publicMethod);
        } else if (maybeContextualKw === "accessor" && !this.isLineTerminator()) {
          this.expectPlugin("decoratorAutoAccessors");
          this.resetPreviousNodeTrailingComments(key);
          const isPrivate2 = this.match(139);
          this.parseClassElementName(publicProp);
          this.pushClassAccessorProperty(classBody, accessorProp, isPrivate2);
        } else if (this.isLineTerminator()) {
          if (isPrivate) {
            this.pushClassPrivateProperty(classBody, privateProp);
          } else {
            this.pushClassProperty(classBody, publicProp);
          }
        } else {
          this.unexpected();
        }
      }
      parseClassElementName(member) {
        const {
          type,
          value
        } = this.state;
        if ((type === 132 || type === 134) && member.static && value === "prototype") {
          this.raise(Errors.StaticPrototype, this.state.startLoc);
        }
        if (type === 139) {
          if (value === "constructor") {
            this.raise(Errors.ConstructorClassPrivateField, this.state.startLoc);
          }
          const key = this.parsePrivateName();
          member.key = key;
          return key;
        }
        this.parsePropertyName(member);
        return member.key;
      }
      parseClassStaticBlock(classBody, member) {
        var _member$decorators;
        this.scope.enter(576 | 128 | 16);
        const oldLabels = this.state.labels;
        this.state.labels = [];
        this.prodParam.enter(0);
        const body = member.body = [];
        this.parseBlockOrModuleBlockBody(body, void 0, false, 8);
        this.prodParam.exit();
        this.scope.exit();
        this.state.labels = oldLabels;
        classBody.body.push(this.finishNode(member, "StaticBlock"));
        if ((_member$decorators = member.decorators) != null && _member$decorators.length) {
          this.raise(Errors.DecoratorStaticBlock, member);
        }
      }
      pushClassProperty(classBody, prop) {
        if (!prop.computed && this.nameIsConstructor(prop.key)) {
          this.raise(Errors.ConstructorClassField, prop.key);
        }
        classBody.body.push(this.parseClassProperty(prop));
      }
      pushClassPrivateProperty(classBody, prop) {
        const node = this.parseClassPrivateProperty(prop);
        classBody.body.push(node);
        this.classScope.declarePrivateName(this.getPrivateNameSV(node.key), 0, node.key.loc.start);
      }
      pushClassAccessorProperty(classBody, prop, isPrivate) {
        if (!isPrivate && !prop.computed && this.nameIsConstructor(prop.key)) {
          this.raise(Errors.ConstructorClassField, prop.key);
        }
        const node = this.parseClassAccessorProperty(prop);
        classBody.body.push(node);
        if (isPrivate) {
          this.classScope.declarePrivateName(this.getPrivateNameSV(node.key), 0, node.key.loc.start);
        }
      }
      pushClassMethod(classBody, method, isGenerator, isAsync, isConstructor, allowsDirectSuper) {
        classBody.body.push(this.parseMethod(method, isGenerator, isAsync, isConstructor, allowsDirectSuper, "ClassMethod", true));
      }
      pushClassPrivateMethod(classBody, method, isGenerator, isAsync) {
        const node = this.parseMethod(method, isGenerator, isAsync, false, false, "ClassPrivateMethod", true);
        classBody.body.push(node);
        const kind = node.kind === "get" ? node.static ? 6 : 2 : node.kind === "set" ? node.static ? 5 : 1 : 0;
        this.declareClassPrivateMethodInScope(node, kind);
      }
      declareClassPrivateMethodInScope(node, kind) {
        this.classScope.declarePrivateName(this.getPrivateNameSV(node.key), kind, node.key.loc.start);
      }
      parsePostMemberNameModifiers(methodOrProp) {
      }
      parseClassPrivateProperty(node) {
        this.parseInitializer(node);
        this.semicolon();
        return this.finishNode(node, "ClassPrivateProperty");
      }
      parseClassProperty(node) {
        this.parseInitializer(node);
        this.semicolon();
        return this.finishNode(node, "ClassProperty");
      }
      parseClassAccessorProperty(node) {
        this.parseInitializer(node);
        this.semicolon();
        return this.finishNode(node, "ClassAccessorProperty");
      }
      parseInitializer(node) {
        this.scope.enter(576 | 16);
        this.expressionScope.enter(newExpressionScope());
        this.prodParam.enter(0);
        node.value = this.eat(29) ? this.parseMaybeAssignAllowIn() : null;
        this.expressionScope.exit();
        this.prodParam.exit();
        this.scope.exit();
      }
      parseClassId(node, isStatement, optionalId, bindingType = 8331) {
        if (tokenIsIdentifier(this.state.type)) {
          node.id = this.parseIdentifier();
          if (isStatement) {
            this.declareNameFromIdentifier(node.id, bindingType);
          }
        } else {
          if (optionalId || !isStatement) {
            node.id = null;
          } else {
            throw this.raise(Errors.MissingClassName, this.state.startLoc);
          }
        }
      }
      parseClassSuper(node) {
        node.superClass = this.eat(81) ? this.parseExprSubscripts() : null;
      }
      parseExport(node, decorators) {
        const maybeDefaultIdentifier = this.parseMaybeImportPhase(node, true);
        const hasDefault = this.maybeParseExportDefaultSpecifier(node, maybeDefaultIdentifier);
        const parseAfterDefault = !hasDefault || this.eat(12);
        const hasStar = parseAfterDefault && this.eatExportStar(node);
        const hasNamespace = hasStar && this.maybeParseExportNamespaceSpecifier(node);
        const parseAfterNamespace = parseAfterDefault && (!hasNamespace || this.eat(12));
        const isFromRequired = hasDefault || hasStar;
        if (hasStar && !hasNamespace) {
          if (hasDefault) this.unexpected();
          if (decorators) {
            throw this.raise(Errors.UnsupportedDecoratorExport, node);
          }
          this.parseExportFrom(node, true);
          this.sawUnambiguousESM = true;
          return this.finishNode(node, "ExportAllDeclaration");
        }
        const hasSpecifiers = this.maybeParseExportNamedSpecifiers(node);
        if (hasDefault && parseAfterDefault && !hasStar && !hasSpecifiers) {
          this.unexpected(null, 5);
        }
        if (hasNamespace && parseAfterNamespace) {
          this.unexpected(null, 98);
        }
        let hasDeclaration;
        if (isFromRequired || hasSpecifiers) {
          hasDeclaration = false;
          if (decorators) {
            throw this.raise(Errors.UnsupportedDecoratorExport, node);
          }
          this.parseExportFrom(node, isFromRequired);
        } else {
          hasDeclaration = this.maybeParseExportDeclaration(node);
        }
        if (isFromRequired || hasSpecifiers || hasDeclaration) {
          var _node2$declaration;
          const node2 = node;
          this.checkExport(node2, true, false, !!node2.source);
          if (((_node2$declaration = node2.declaration) == null ? void 0 : _node2$declaration.type) === "ClassDeclaration") {
            this.maybeTakeDecorators(decorators, node2.declaration, node2);
          } else if (decorators) {
            throw this.raise(Errors.UnsupportedDecoratorExport, node);
          }
          this.sawUnambiguousESM = true;
          return this.finishNode(node2, "ExportNamedDeclaration");
        }
        if (this.eat(65)) {
          const node2 = node;
          const decl = this.parseExportDefaultExpression();
          node2.declaration = decl;
          if (decl.type === "ClassDeclaration") {
            this.maybeTakeDecorators(decorators, decl, node2);
          } else if (decorators) {
            throw this.raise(Errors.UnsupportedDecoratorExport, node);
          }
          this.checkExport(node2, true, true);
          this.sawUnambiguousESM = true;
          return this.finishNode(node2, "ExportDefaultDeclaration");
        }
        throw this.unexpected(null, 5);
      }
      eatExportStar(node) {
        return this.eat(55);
      }
      maybeParseExportDefaultSpecifier(node, maybeDefaultIdentifier) {
        if (maybeDefaultIdentifier || this.isExportDefaultSpecifier()) {
          this.expectPlugin("exportDefaultFrom", maybeDefaultIdentifier == null ? void 0 : maybeDefaultIdentifier.loc.start);
          const id = maybeDefaultIdentifier || this.parseIdentifier(true);
          const specifier = this.startNodeAtNode(id);
          specifier.exported = id;
          node.specifiers = [this.finishNode(specifier, "ExportDefaultSpecifier")];
          return true;
        }
        return false;
      }
      maybeParseExportNamespaceSpecifier(node) {
        if (this.isContextual(93)) {
          var _ref, _ref$specifiers;
          (_ref$specifiers = (_ref = node).specifiers) != null ? _ref$specifiers : _ref.specifiers = [];
          const specifier = this.startNodeAt(this.state.lastTokStartLoc);
          this.next();
          specifier.exported = this.parseModuleExportName();
          node.specifiers.push(this.finishNode(specifier, "ExportNamespaceSpecifier"));
          return true;
        }
        return false;
      }
      maybeParseExportNamedSpecifiers(node) {
        if (this.match(5)) {
          const node2 = node;
          if (!node2.specifiers) node2.specifiers = [];
          const isTypeExport = node2.exportKind === "type";
          node2.specifiers.push(...this.parseExportSpecifiers(isTypeExport));
          node2.source = null;
          if (this.hasPlugin("importAssertions")) {
            node2.assertions = [];
          } else {
            node2.attributes = [];
          }
          node2.declaration = null;
          return true;
        }
        return false;
      }
      maybeParseExportDeclaration(node) {
        if (this.shouldParseExportDeclaration()) {
          node.specifiers = [];
          node.source = null;
          if (this.hasPlugin("importAssertions")) {
            node.assertions = [];
          } else {
            node.attributes = [];
          }
          node.declaration = this.parseExportDeclaration(node);
          return true;
        }
        return false;
      }
      isAsyncFunction() {
        if (!this.isContextual(95)) return false;
        const next = this.nextTokenInLineStart();
        return this.isUnparsedContextual(next, "function");
      }
      parseExportDefaultExpression() {
        const expr = this.startNode();
        if (this.match(68)) {
          this.next();
          return this.parseFunction(expr, 1 | 4);
        } else if (this.isAsyncFunction()) {
          this.next();
          this.next();
          return this.parseFunction(expr, 1 | 4 | 8);
        }
        if (this.match(80)) {
          return this.parseClass(expr, true, true);
        }
        if (this.match(26)) {
          if (this.hasPlugin("decorators") && this.getPluginOption("decorators", "decoratorsBeforeExport") === true) {
            this.raise(Errors.DecoratorBeforeExport, this.state.startLoc);
          }
          return this.parseClass(this.maybeTakeDecorators(this.parseDecorators(false), this.startNode()), true, true);
        }
        if (this.match(75) || this.match(74) || this.isLet() || this.isUsing() || this.isAwaitUsing()) {
          throw this.raise(Errors.UnsupportedDefaultExport, this.state.startLoc);
        }
        const res = this.parseMaybeAssignAllowIn();
        this.semicolon();
        return res;
      }
      parseExportDeclaration(node) {
        if (this.match(80)) {
          const node2 = this.parseClass(this.startNode(), true, false);
          return node2;
        }
        return this.parseStatementListItem();
      }
      isExportDefaultSpecifier() {
        const {
          type
        } = this.state;
        if (tokenIsIdentifier(type)) {
          if (type === 95 && !this.state.containsEsc || type === 100) {
            return false;
          }
          if ((type === 130 || type === 129) && !this.state.containsEsc) {
            const next2 = this.nextTokenStart();
            const nextChar = this.input.charCodeAt(next2);
            if (nextChar === 123 || this.chStartsBindingIdentifier(nextChar, next2) && !this.input.startsWith("from", next2)) {
              this.expectOnePlugin(["flow", "typescript"]);
              return false;
            }
          }
        } else if (!this.match(65)) {
          return false;
        }
        const next = this.nextTokenStart();
        const hasFrom = this.isUnparsedContextual(next, "from");
        if (this.input.charCodeAt(next) === 44 || tokenIsIdentifier(this.state.type) && hasFrom) {
          return true;
        }
        if (this.match(65) && hasFrom) {
          const nextAfterFrom = this.input.charCodeAt(this.nextTokenStartSince(next + 4));
          return nextAfterFrom === 34 || nextAfterFrom === 39;
        }
        return false;
      }
      parseExportFrom(node, expect) {
        if (this.eatContextual(98)) {
          node.source = this.parseImportSource();
          this.checkExport(node);
          this.maybeParseImportAttributes(node);
          this.checkJSONModuleImport(node);
        } else if (expect) {
          this.unexpected();
        }
        this.semicolon();
      }
      shouldParseExportDeclaration() {
        const {
          type
        } = this.state;
        if (type === 26) {
          this.expectOnePlugin(["decorators", "decorators-legacy"]);
          if (this.hasPlugin("decorators")) {
            if (this.getPluginOption("decorators", "decoratorsBeforeExport") === true) {
              this.raise(Errors.DecoratorBeforeExport, this.state.startLoc);
            }
            return true;
          }
        }
        if (this.isUsing()) {
          this.raise(Errors.UsingDeclarationExport, this.state.startLoc);
          return true;
        }
        if (this.isAwaitUsing()) {
          this.raise(Errors.UsingDeclarationExport, this.state.startLoc);
          return true;
        }
        return type === 74 || type === 75 || type === 68 || type === 80 || this.isLet() || this.isAsyncFunction();
      }
      checkExport(node, checkNames, isDefault, isFrom) {
        if (checkNames) {
          var _node$specifiers;
          if (isDefault) {
            this.checkDuplicateExports(node, "default");
            if (this.hasPlugin("exportDefaultFrom")) {
              var _declaration$extra;
              const declaration = node.declaration;
              if (declaration.type === "Identifier" && declaration.name === "from" && declaration.end - declaration.start === 4 && !((_declaration$extra = declaration.extra) != null && _declaration$extra.parenthesized)) {
                this.raise(Errors.ExportDefaultFromAsIdentifier, declaration);
              }
            }
          } else if ((_node$specifiers = node.specifiers) != null && _node$specifiers.length) {
            for (const specifier of node.specifiers) {
              const {
                exported
              } = specifier;
              const exportName = exported.type === "Identifier" ? exported.name : exported.value;
              this.checkDuplicateExports(specifier, exportName);
              if (!isFrom && specifier.local) {
                const {
                  local
                } = specifier;
                if (local.type !== "Identifier") {
                  this.raise(Errors.ExportBindingIsString, specifier, {
                    localName: local.value,
                    exportName
                  });
                } else {
                  this.checkReservedWord(local.name, local.loc.start, true, false);
                  this.scope.checkLocalExport(local);
                }
              }
            }
          } else if (node.declaration) {
            const decl = node.declaration;
            if (decl.type === "FunctionDeclaration" || decl.type === "ClassDeclaration") {
              const {
                id
              } = decl;
              if (!id) throw new Error("Assertion failure");
              this.checkDuplicateExports(node, id.name);
            } else if (decl.type === "VariableDeclaration") {
              for (const declaration of decl.declarations) {
                this.checkDeclaration(declaration.id);
              }
            }
          }
        }
      }
      checkDeclaration(node) {
        if (node.type === "Identifier") {
          this.checkDuplicateExports(node, node.name);
        } else if (node.type === "ObjectPattern") {
          for (const prop of node.properties) {
            this.checkDeclaration(prop);
          }
        } else if (node.type === "ArrayPattern") {
          for (const elem of node.elements) {
            if (elem) {
              this.checkDeclaration(elem);
            }
          }
        } else if (node.type === "ObjectProperty") {
          this.checkDeclaration(node.value);
        } else if (node.type === "RestElement") {
          this.checkDeclaration(node.argument);
        } else if (node.type === "AssignmentPattern") {
          this.checkDeclaration(node.left);
        }
      }
      checkDuplicateExports(node, exportName) {
        if (this.exportedIdentifiers.has(exportName)) {
          if (exportName === "default") {
            this.raise(Errors.DuplicateDefaultExport, node);
          } else {
            this.raise(Errors.DuplicateExport, node, {
              exportName
            });
          }
        }
        this.exportedIdentifiers.add(exportName);
      }
      parseExportSpecifiers(isInTypeExport) {
        const nodes = [];
        let first = true;
        this.expect(5);
        while (!this.eat(8)) {
          if (first) {
            first = false;
          } else {
            this.expect(12);
            if (this.eat(8)) break;
          }
          const isMaybeTypeOnly = this.isContextual(130);
          const isString = this.match(134);
          const node = this.startNode();
          node.local = this.parseModuleExportName();
          nodes.push(this.parseExportSpecifier(node, isString, isInTypeExport, isMaybeTypeOnly));
        }
        return nodes;
      }
      parseExportSpecifier(node, isString, isInTypeExport, isMaybeTypeOnly) {
        if (this.eatContextual(93)) {
          node.exported = this.parseModuleExportName();
        } else if (isString) {
          node.exported = this.cloneStringLiteral(node.local);
        } else if (!node.exported) {
          node.exported = this.cloneIdentifier(node.local);
        }
        return this.finishNode(node, "ExportSpecifier");
      }
      parseModuleExportName() {
        if (this.match(134)) {
          const result = this.parseStringLiteral(this.state.value);
          const surrogate = loneSurrogate.exec(result.value);
          if (surrogate) {
            this.raise(Errors.ModuleExportNameHasLoneSurrogate, result, {
              surrogateCharCode: surrogate[0].charCodeAt(0)
            });
          }
          return result;
        }
        return this.parseIdentifier(true);
      }
      isJSONModuleImport(node) {
        if (node.assertions != null) {
          return node.assertions.some(({
            key,
            value
          }) => {
            return value.value === "json" && (key.type === "Identifier" ? key.name === "type" : key.value === "type");
          });
        }
        return false;
      }
      checkImportReflection(node) {
        const {
          specifiers
        } = node;
        const singleBindingType = specifiers.length === 1 ? specifiers[0].type : null;
        if (node.phase === "source") {
          if (singleBindingType !== "ImportDefaultSpecifier") {
            this.raise(Errors.SourcePhaseImportRequiresDefault, specifiers[0].loc.start);
          }
        } else if (node.phase === "defer") {
          if (singleBindingType !== "ImportNamespaceSpecifier") {
            this.raise(Errors.DeferImportRequiresNamespace, specifiers[0].loc.start);
          }
        } else if (node.module) {
          var _node$assertions;
          if (singleBindingType !== "ImportDefaultSpecifier") {
            this.raise(Errors.ImportReflectionNotBinding, specifiers[0].loc.start);
          }
          if (((_node$assertions = node.assertions) == null ? void 0 : _node$assertions.length) > 0) {
            this.raise(Errors.ImportReflectionHasAssertion, specifiers[0].loc.start);
          }
        }
      }
      checkJSONModuleImport(node) {
        if (this.isJSONModuleImport(node) && node.type !== "ExportAllDeclaration") {
          const {
            specifiers
          } = node;
          if (specifiers != null) {
            const nonDefaultNamedSpecifier = specifiers.find((specifier) => {
              let imported;
              if (specifier.type === "ExportSpecifier") {
                imported = specifier.local;
              } else if (specifier.type === "ImportSpecifier") {
                imported = specifier.imported;
              }
              if (imported !== void 0) {
                return imported.type === "Identifier" ? imported.name !== "default" : imported.value !== "default";
              }
            });
            if (nonDefaultNamedSpecifier !== void 0) {
              this.raise(Errors.ImportJSONBindingNotDefault, nonDefaultNamedSpecifier.loc.start);
            }
          }
        }
      }
      isPotentialImportPhase(isExport) {
        if (isExport) return false;
        return this.isContextual(105) || this.isContextual(97) || this.isContextual(127);
      }
      applyImportPhase(node, isExport, phase, loc) {
        if (isExport) {
          return;
        }
        if (phase === "module") {
          this.expectPlugin("importReflection", loc);
          node.module = true;
        } else if (this.hasPlugin("importReflection")) {
          node.module = false;
        }
        if (phase === "source") {
          this.expectPlugin("sourcePhaseImports", loc);
          node.phase = "source";
        } else if (phase === "defer") {
          this.expectPlugin("deferredImportEvaluation", loc);
          node.phase = "defer";
        } else if (this.hasPlugin("sourcePhaseImports")) {
          node.phase = null;
        }
      }
      parseMaybeImportPhase(node, isExport) {
        if (!this.isPotentialImportPhase(isExport)) {
          this.applyImportPhase(node, isExport, null);
          return null;
        }
        const phaseIdentifier = this.startNode();
        const phaseIdentifierName = this.parseIdentifierName(true);
        const {
          type
        } = this.state;
        const isImportPhase = tokenIsKeywordOrIdentifier(type) ? type !== 98 || this.lookaheadCharCode() === 102 : type !== 12;
        if (isImportPhase) {
          this.applyImportPhase(node, isExport, phaseIdentifierName, phaseIdentifier.loc.start);
          return null;
        } else {
          this.applyImportPhase(node, isExport, null);
          return this.createIdentifier(phaseIdentifier, phaseIdentifierName);
        }
      }
      isPrecedingIdImportPhase(phase) {
        const {
          type
        } = this.state;
        return tokenIsIdentifier(type) ? type !== 98 || this.lookaheadCharCode() === 102 : type !== 12;
      }
      parseImport(node) {
        if (this.match(134)) {
          return this.parseImportSourceAndAttributes(node);
        }
        return this.parseImportSpecifiersAndAfter(node, this.parseMaybeImportPhase(node, false));
      }
      parseImportSpecifiersAndAfter(node, maybeDefaultIdentifier) {
        node.specifiers = [];
        const hasDefault = this.maybeParseDefaultImportSpecifier(node, maybeDefaultIdentifier);
        const parseNext = !hasDefault || this.eat(12);
        const hasStar = parseNext && this.maybeParseStarImportSpecifier(node);
        if (parseNext && !hasStar) this.parseNamedImportSpecifiers(node);
        this.expectContextual(98);
        return this.parseImportSourceAndAttributes(node);
      }
      parseImportSourceAndAttributes(node) {
        var _node$specifiers2;
        (_node$specifiers2 = node.specifiers) != null ? _node$specifiers2 : node.specifiers = [];
        node.source = this.parseImportSource();
        this.maybeParseImportAttributes(node);
        this.checkImportReflection(node);
        this.checkJSONModuleImport(node);
        this.semicolon();
        this.sawUnambiguousESM = true;
        return this.finishNode(node, "ImportDeclaration");
      }
      parseImportSource() {
        if (!this.match(134)) this.unexpected();
        return this.parseExprAtom();
      }
      parseImportSpecifierLocal(node, specifier, type) {
        specifier.local = this.parseIdentifier();
        node.specifiers.push(this.finishImportSpecifier(specifier, type));
      }
      finishImportSpecifier(specifier, type, bindingType = 8201) {
        this.checkLVal(specifier.local, {
          type
        }, bindingType);
        return this.finishNode(specifier, type);
      }
      parseImportAttributes() {
        this.expect(5);
        const attrs = [];
        const attrNames = /* @__PURE__ */ new Set();
        do {
          if (this.match(8)) {
            break;
          }
          const node = this.startNode();
          const keyName3 = this.state.value;
          if (attrNames.has(keyName3)) {
            this.raise(Errors.ModuleAttributesWithDuplicateKeys, this.state.startLoc, {
              key: keyName3
            });
          }
          attrNames.add(keyName3);
          if (this.match(134)) {
            node.key = this.parseStringLiteral(keyName3);
          } else {
            node.key = this.parseIdentifier(true);
          }
          this.expect(14);
          if (!this.match(134)) {
            throw this.raise(Errors.ModuleAttributeInvalidValue, this.state.startLoc);
          }
          node.value = this.parseStringLiteral(this.state.value);
          attrs.push(this.finishNode(node, "ImportAttribute"));
        } while (this.eat(12));
        this.expect(8);
        return attrs;
      }
      parseModuleAttributes() {
        const attrs = [];
        const attributes = /* @__PURE__ */ new Set();
        do {
          const node = this.startNode();
          node.key = this.parseIdentifier(true);
          if (node.key.name !== "type") {
            this.raise(Errors.ModuleAttributeDifferentFromType, node.key);
          }
          if (attributes.has(node.key.name)) {
            this.raise(Errors.ModuleAttributesWithDuplicateKeys, node.key, {
              key: node.key.name
            });
          }
          attributes.add(node.key.name);
          this.expect(14);
          if (!this.match(134)) {
            throw this.raise(Errors.ModuleAttributeInvalidValue, this.state.startLoc);
          }
          node.value = this.parseStringLiteral(this.state.value);
          attrs.push(this.finishNode(node, "ImportAttribute"));
        } while (this.eat(12));
        return attrs;
      }
      maybeParseImportAttributes(node) {
        let attributes;
        var useWith = false;
        if (this.match(76)) {
          if (this.hasPrecedingLineBreak() && this.lookaheadCharCode() === 40) {
            return;
          }
          this.next();
          if (this.hasPlugin("moduleAttributes")) {
            attributes = this.parseModuleAttributes();
            this.addExtra(node, "deprecatedWithLegacySyntax", true);
          } else {
            attributes = this.parseImportAttributes();
          }
          useWith = true;
        } else if (this.isContextual(94) && !this.hasPrecedingLineBreak()) {
          if (!this.hasPlugin("deprecatedImportAssert") && !this.hasPlugin("importAssertions")) {
            this.raise(Errors.ImportAttributesUseAssert, this.state.startLoc);
          }
          if (!this.hasPlugin("importAssertions")) {
            this.addExtra(node, "deprecatedAssertSyntax", true);
          }
          this.next();
          attributes = this.parseImportAttributes();
        } else {
          attributes = [];
        }
        if (!useWith && this.hasPlugin("importAssertions")) {
          node.assertions = attributes;
        } else {
          node.attributes = attributes;
        }
      }
      maybeParseDefaultImportSpecifier(node, maybeDefaultIdentifier) {
        if (maybeDefaultIdentifier) {
          const specifier = this.startNodeAtNode(maybeDefaultIdentifier);
          specifier.local = maybeDefaultIdentifier;
          node.specifiers.push(this.finishImportSpecifier(specifier, "ImportDefaultSpecifier"));
          return true;
        } else if (tokenIsKeywordOrIdentifier(this.state.type)) {
          this.parseImportSpecifierLocal(node, this.startNode(), "ImportDefaultSpecifier");
          return true;
        }
        return false;
      }
      maybeParseStarImportSpecifier(node) {
        if (this.match(55)) {
          const specifier = this.startNode();
          this.next();
          this.expectContextual(93);
          this.parseImportSpecifierLocal(node, specifier, "ImportNamespaceSpecifier");
          return true;
        }
        return false;
      }
      parseNamedImportSpecifiers(node) {
        let first = true;
        this.expect(5);
        while (!this.eat(8)) {
          if (first) {
            first = false;
          } else {
            if (this.eat(14)) {
              throw this.raise(Errors.DestructureNamedImport, this.state.startLoc);
            }
            this.expect(12);
            if (this.eat(8)) break;
          }
          const specifier = this.startNode();
          const importedIsString = this.match(134);
          const isMaybeTypeOnly = this.isContextual(130);
          specifier.imported = this.parseModuleExportName();
          const importSpecifier = this.parseImportSpecifier(specifier, importedIsString, node.importKind === "type" || node.importKind === "typeof", isMaybeTypeOnly, void 0);
          node.specifiers.push(importSpecifier);
        }
      }
      parseImportSpecifier(specifier, importedIsString, isInTypeOnlyImport, isMaybeTypeOnly, bindingType) {
        if (this.eatContextual(93)) {
          specifier.local = this.parseIdentifier();
        } else {
          const {
            imported
          } = specifier;
          if (importedIsString) {
            throw this.raise(Errors.ImportBindingIsString, specifier, {
              importName: imported.value
            });
          }
          this.checkReservedWord(imported.name, specifier.loc.start, true, true);
          if (!specifier.local) {
            specifier.local = this.cloneIdentifier(imported);
          }
        }
        return this.finishImportSpecifier(specifier, "ImportSpecifier", bindingType);
      }
      isThisParam(param) {
        return param.type === "Identifier" && param.name === "this";
      }
    };
    var Parser = class extends StatementParser {
      constructor(options, input, pluginsMap) {
        const normalizedOptions = getOptions(options);
        super(normalizedOptions, input);
        this.options = normalizedOptions;
        this.initializeScopes();
        this.plugins = pluginsMap;
        this.filename = normalizedOptions.sourceFilename;
        this.startIndex = normalizedOptions.startIndex;
        let optionFlags = 0;
        if (normalizedOptions.allowAwaitOutsideFunction) {
          optionFlags |= 1;
        }
        if (normalizedOptions.allowReturnOutsideFunction) {
          optionFlags |= 2;
        }
        if (normalizedOptions.allowImportExportEverywhere) {
          optionFlags |= 8;
        }
        if (normalizedOptions.allowSuperOutsideMethod) {
          optionFlags |= 16;
        }
        if (normalizedOptions.allowUndeclaredExports) {
          optionFlags |= 64;
        }
        if (normalizedOptions.allowNewTargetOutsideFunction) {
          optionFlags |= 4;
        }
        if (normalizedOptions.allowYieldOutsideFunction) {
          optionFlags |= 32;
        }
        if (normalizedOptions.ranges) {
          optionFlags |= 128;
        }
        if (normalizedOptions.tokens) {
          optionFlags |= 256;
        }
        if (normalizedOptions.createImportExpressions) {
          optionFlags |= 512;
        }
        if (normalizedOptions.createParenthesizedExpressions) {
          optionFlags |= 1024;
        }
        if (normalizedOptions.errorRecovery) {
          optionFlags |= 2048;
        }
        if (normalizedOptions.attachComment) {
          optionFlags |= 4096;
        }
        if (normalizedOptions.annexB) {
          optionFlags |= 8192;
        }
        this.optionFlags = optionFlags;
      }
      getScopeHandler() {
        return ScopeHandler;
      }
      parse() {
        this.enterInitialScopes();
        const file = this.startNode();
        const program = this.startNode();
        this.nextToken();
        file.errors = null;
        const result = this.parseTopLevel(file, program);
        result.errors = this.state.errors;
        result.comments.length = this.state.commentsLen;
        return result;
      }
    };
    function parse6(input, options) {
      var _options;
      if (((_options = options) == null ? void 0 : _options.sourceType) === "unambiguous") {
        options = Object.assign({}, options);
        try {
          options.sourceType = "module";
          const parser = getParser(options, input);
          const ast = parser.parse();
          if (parser.sawUnambiguousESM) {
            return ast;
          }
          if (parser.ambiguousScriptDifferentAst) {
            try {
              options.sourceType = "script";
              return getParser(options, input).parse();
            } catch (_unused) {
            }
          } else {
            ast.program.sourceType = "script";
          }
          return ast;
        } catch (moduleError) {
          try {
            options.sourceType = "script";
            return getParser(options, input).parse();
          } catch (_unused2) {
          }
          throw moduleError;
        }
      } else {
        return getParser(options, input).parse();
      }
    }
    function parseExpression(input, options) {
      const parser = getParser(options, input);
      if (parser.options.strictMode) {
        parser.state.strict = true;
      }
      return parser.getExpression();
    }
    function generateExportedTokenTypes(internalTokenTypes) {
      const tokenTypes2 = {};
      for (const typeName of Object.keys(internalTokenTypes)) {
        tokenTypes2[typeName] = getExportedToken(internalTokenTypes[typeName]);
      }
      return tokenTypes2;
    }
    var tokTypes = generateExportedTokenTypes(tt);
    function getParser(options, input) {
      let cls = Parser;
      const pluginsMap = /* @__PURE__ */ new Map();
      if (options != null && options.plugins) {
        for (const plugin of options.plugins) {
          let name, opts;
          if (typeof plugin === "string") {
            name = plugin;
          } else {
            [name, opts] = plugin;
          }
          if (!pluginsMap.has(name)) {
            pluginsMap.set(name, opts || {});
          }
        }
        validatePlugins(pluginsMap);
        cls = getParserClass(pluginsMap);
      }
      return new cls(options, input, pluginsMap);
    }
    var parserClassCache = /* @__PURE__ */ new Map();
    function getParserClass(pluginsMap) {
      const pluginList = [];
      for (const name of mixinPluginNames) {
        if (pluginsMap.has(name)) {
          pluginList.push(name);
        }
      }
      const key = pluginList.join("|");
      let cls = parserClassCache.get(key);
      if (!cls) {
        cls = Parser;
        for (const plugin of pluginList) {
          cls = mixinPlugins[plugin](cls);
        }
        parserClassCache.set(key, cls);
      }
      return cls;
    }
    exports2.parse = parse6;
    exports2.parseExpression = parseExpression;
    exports2.tokTypes = tokTypes;
  }
});

// src/args.ts
var FLAGS = {
  "--help": "help",
  "-h": "help",
  "--version": "version",
  "-v": "version",
  "--dry-run": "dryRun",
  "--yes": "yes",
  "-y": "yes",
  "--pods": "pods",
  "--undo": "undo",
  "--skip-connect": "skipConnect",
  "--skip-code": "skipCode",
  "--skip-native": "skipNative",
  "--allow-dirty": "allowDirty",
  "--allow-other-push": "allowOtherPush",
  "--debug": "debug"
};
var VALUES = {
  "--key": "key",
  "--app": "app",
  "--mode": "mode",
  "--pm": "pm",
  "--panel-url": "panelUrl",
  "--api-url": "apiUrl",
  "--integration": "integration",
  "-i": "integration"
};
var REPEATED = {
  "--origin": "origins"
};
function parseArgs(argv) {
  const options = {
    help: false,
    version: false,
    dryRun: false,
    yes: false,
    pods: false,
    undo: false,
    skipConnect: false,
    skipCode: false,
    skipNative: false,
    allowDirty: false,
    allowOtherPush: false,
    debug: false,
    origins: []
  };
  const args = argv.filter((arg, index) => !(index === 0 && arg === "setup"));
  const fail2 = (message) => {
    options.error ??= message;
  };
  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i];
    const eq = arg.startsWith("--") ? arg.indexOf("=") : -1;
    const name = eq > 0 ? arg.slice(0, eq) : arg;
    if (FLAGS[name] !== void 0 && eq < 0) {
      options[FLAGS[name]] = true;
    } else if (VALUES[name] !== void 0 || REPEATED[name] !== void 0) {
      const field = VALUES[name] ?? REPEATED[name];
      let value;
      if (eq > 0) value = arg.slice(eq + 1);
      else {
        value = args[i + 1];
        if (value !== void 0 && !value.startsWith("--") && !(value.startsWith("-") && value.length === 2)) i += 1;
        else value = void 0;
      }
      if (value === void 0 || value === "") {
        fail2(`\`${name}\` needs a value after it.`);
        continue;
      }
      if (field === "origins") options.origins.push(value);
      else if (field === "mode" && value !== "expo" && value !== "bare") fail2("`--mode` is `expo` or `bare`.");
      else if (field === "pm" && !["npm", "yarn", "pnpm", "bun"].includes(value)) fail2("`--pm` is `npm`, `yarn`, `pnpm` or `bun`.");
      else options[field] = value;
    } else {
      fail2(`Unknown option: ${arg}`);
    }
  }
  return options;
}
function keyProblem(key) {
  if (typeof key !== "string" || !key) return "The key is empty.";
  if (key.startsWith("sk_")) {
    return "That looks like a SECRET key (it starts with sk_). A secret key must never go into an app or a terminal log: anyone who gets it can send notifications to all your users. Use the PUBLIC key of the project (pk_live_... or pk_test_...) and rotate the secret key if it was exposed.";
  }
  if (!/^pk_[A-Za-z0-9_.-]{4,}$/.test(key)) return "That is not a public key. A public key starts with pk_live_ or pk_test_.";
  return null;
}
var pending = (steps) => steps.filter((step) => step.status === "manual" || step.status === "failed");
function summarize(steps, checks = []) {
  const left = pending(steps);
  if (left.length > 0) {
    const lines = left.map((step) => step.line ? `- ${step.label}: ${step.line}` : `- ${step.label}`);
    lines.push(`${left.length} manual step(s) left`);
    return { lines, code: 2 };
  }
  if (checks.length > 0) return { lines: [`Finished what the wizard can do. ${checks.join(" ")}`], code: 0 };
  const changed = steps.some((step) => step.status === "done");
  return { lines: [changed ? "Done." : "Nothing to change."], code: 0 };
}
var HELP_TEXT = (version) => `Espresso Notify setup wizard ${version}

Usage: npx @espresso-notify/wizard [options]

Connects your app to Espresso Notify: signs you in in the browser, installs the SDK and wires it into your code.

Options:
  -i, --integration <name>  the platform to set up (detected from the project when missing)
  --dry-run                 print what the wizard would do and change nothing
  -y, --yes                 do not ask anything (for CI)
  --key <pk>                the public key of your project (pk_live_... or pk_test_...)
  --skip-connect            do not sign in; take the key from --key or paste it
  --skip-code               install and configure the plugin only; print the hook snippet
  --skip-native             do not change native files
  --pods                    run \`pod install\` without asking
  --undo                    remove what the wizard inserted
  --allow-dirty             go on with uncommitted changes in git
  --allow-other-push        go on when another push library is installed
  --app <folder>            the app folder in a monorepo
  --mode <name>             decide when the project fits more than one kind
  --pm <npm|yarn|pnpm|bun>  the package manager, when there are several lock files or none
  --origin <url>            a site address that may use the key; repeat it for more
  --panel-url <url>         the dashboard address (https or loopback)
  --api-url <url>           the API address (https or loopback)
  --debug                   print the steps on screen, never the key
  -v, --version             print the version
  -h, --help                print this text

Environment:
  ESPRESSO_PUBLIC_KEY       the public key of your project; wins over --key and skips the browser login

Exit codes:
  0  done, or nothing to do
  1  refused: not a project the wizard handles, a version below the floor, a secret key, an unknown option, you said no,
     uncommitted changes or another push library without the option that allows them, another run in progress
  2  a step failed or a manual step is left, or the login could not be completed
`;

// src/constants.ts
var ENDPOINTS = {
  api: true ? "https://api.espressonotify.com" : "",
  panel: true ? "https://espressonotify.com" : ""
};
var NODE_FLOOR = "18.18.0";

// src/credentials/closing.ts
var IOS_FILE = "GoogleService-Info.plist";
var EAS_INIT_COMMAND = "npx eas-cli@latest init";
var CONNECTED = "The project is connected; it only receives push after these credentials.";
var SETTINGS_PAGE = "settings/native-push";
var DOCS = "https://docs.espressonotify.com/docs/react-native";
var EXPO_BUILD = "Expo Go does not receive remote push. Make a development build: `npx expo run:ios`, `npx expo run:android` or EAS Build. The wizard does not run it.";
var BARE_BUILD = "Build and run the app yourself: `npx react-native run-ios` and `npx react-native run-android`. The wizard does not run it.";
function fileItem(label, fact, why, where) {
  if (fact.state === "found") return null;
  if (fact.state === "missing") return { title: label, why, where };
  return { title: `${label} (it does not match this app)`, why: `${fact.where} has ${fact.inFile}, and the app has ${fact.inApp}. The wizard did not change the file`, where };
}
function itemsOf(state) {
  const { kind, facts, panel } = state;
  const items = [];
  const add = (item) => {
    if (item) items.push(item);
  };
  if (kind === "expo") {
    if (facts.eas !== "found") {
      items.push({ title: "Expo account and EAS project", why: "the Expo push token needs extra.eas.projectId (without it the app cannot get a token)", where: `run \`${EAS_INIT_COMMAND}\`; it signs you in to Expo yourself` });
    }
    items.push({ title: "Apple push key (APNs)", why: "iOS notifications go through Apple; EAS keeps the key with your Apple Developer account", where: "run `npx eas-cli@latest credentials`, iOS, Push Notifications (https://docs.expo.dev/app-signing/app-credentials/)" });
    items.push({ title: "Google service account (FCM V1)", why: "Android notifications go through Firebase Cloud Messaging, and EAS needs the service account to send them", where: "Firebase console, Project settings, Service accounts, Generate new private key; then `npx eas-cli@latest credentials`, Android, Google Service Account" });
    if (facts.android) add(fileItem("google-services.json", facts.android, "the Android build needs it", `Firebase console, Project settings, Your apps, Android app, Download google-services.json; put it in ${facts.android.where}`));
    if (facts.ios && facts.ios.state === "mismatch") add(fileItem(IOS_FILE, facts.ios, "it must belong to this app", "Firebase console, Project settings, Your apps, iOS app"));
    if (panel && !panel.expo) items.push({ title: "Expo access token in the dashboard", why: "the dashboard has no Expo credentials for this project", where: `the project page ${SETTINGS_PAGE} (Settings, Native Push)` });
    return items;
  }
  items.push({ title: "Firebase project", why: "React Native Firebase needs a project with your Android and iOS apps registered", where: "https://console.firebase.google.com" });
  if (facts.android) add(fileItem("google-services.json", facts.android, "the Android build needs it; the Gradle plugin the wizard added reads it", `Firebase console, Project settings, Your apps, Android app, Download google-services.json; put it in ${facts.android.where}`));
  if (facts.ios) add(fileItem(IOS_FILE, facts.ios, "FirebaseApp.configure() needs it; until it is in the app the wizard keeps that call off", `Firebase console, Project settings, Your apps, iOS app, Download GoogleService-Info.plist; put it in ${facts.ios.where} and run the wizard again to link it to the Xcode target`));
  if (facts.ios) items.push({ title: "Apple push key (.p8)", why: "Firebase sends to iOS through APNs and needs your key", where: "Apple Developer, Keys, create an APNs key; upload the .p8 in the Firebase console, Project settings, Cloud Messaging" });
  if (!panel || !panel.fcm) {
    items.push({
      title: "Firebase service account in the dashboard",
      why: panel ? "the dashboard has no push credentials for this project, so it cannot send through FCM" : "the dashboard needs it to send through FCM",
      where: `the project page ${SETTINGS_PAGE} (Settings, Native Push); the file is in the Firebase console, Project settings, Service accounts, Generate new private key (it is not the google-services.json of the app)`
    });
  }
  return items;
}
function foundLines(state) {
  const lines = [];
  const { facts } = state;
  if (facts.eas === "found") lines.push("extra.eas.projectId: found");
  if (facts.android?.state === "found") lines.push(`${facts.android.where}: found, its package_name matches the app`);
  if (facts.ios?.state === "found") lines.push(`${facts.ios.where}: found, its BUNDLE_ID matches the app`);
  if (state.panel) {
    const have = [state.panel.fcm && "FCM", state.panel.apns && "APNs", state.panel.expo && "Expo"].filter(Boolean);
    if (have.length > 0) lines.push(`the dashboard already has the ${have.join(", ")} credentials of this project`);
  }
  return lines;
}
var HTTPS_CHECK = "The site has to be served over HTTPS, or from http://localhost over plain http. An address of the local network over http is not a secure context, so the browser will not subscribe there.";
var IPHONE_CHECK = "On iPhone and iPad the page has to be added to the Home Screen first, and the web app needs a manifest.";
var REWRITE_CHECK = "If your host sends unknown routes to index.html, add an exception for /push/espressonotify/ so the worker is served as the file it is.";
var KEYS_CHECK = "Web Push keys: generate them under the Web Push tab of your project if it has none.";
function webChecks(state) {
  const web = state.facts.web;
  const lines = [...(web?.notes ?? []).flatMap((note) => ["", `Note: ${note}`]), "", "To check:", `  - ${HTTPS_CHECK}`, `  - ${IPHONE_CHECK}`];
  if (web?.rewrites === true) lines.push(`  - ${REWRITE_CHECK}`);
  if (state.webPush !== true) {
    lines.push(
      state.webPush === false ? "  - Web Push keys: the project has none yet. Generate them under the Web Push tab of your project, or the subscription fails." : `  - ${KEYS_CHECK} This run did not ask the dashboard, so the wizard cannot tell.`
    );
  }
  if (web) lines.push(`  - The development address is http://localhost:${web.devPort}. Another port is another site: add it under Allowed web origins as well.`);
  lines.push(`  - To try it, add a button that calls enableNotifications() from a click${web ? `, for example ${web.button}` : ""}; open the site, click it, and look for the subscription under the Web Push tab of your project.`);
  return lines;
}
function closing(state) {
  const { lines: head, code } = summarize(state.steps, state.checks ?? []);
  if (state.kind === "web") return { lines: [...head, ...webChecks(state)], code };
  const lines = [...head, "", CONNECTED];
  if (state.panel && !state.panel.fcm && !state.panel.apns && !state.panel.expo) {
    lines.push(`The dashboard has no push credentials for this project yet: open the project page ${SETTINGS_PAGE} (Settings, Native Push).`);
  } else if (!state.panel) {
    lines.push(`Check what the dashboard has on the project page ${SETTINGS_PAGE} (Settings, Native Push): this run did not ask the dashboard.`);
  }
  lines.push("", "Credentials you provide:");
  for (const item of itemsOf(state)) lines.push(`  - ${item.title}: ${item.why}. ${item.where}.`);
  const found = foundLines(state);
  if (found.length > 0) lines.push("", "Checked, found:", ...found.map((line2) => `  - ${line2}`));
  lines.push("", state.kind === "expo" ? EXPO_BUILD : BARE_BUILD);
  lines.push(`Optional, not a step: to link a device to your own user call \`identify\` with the \`externalId\` of the user; a project that requires proof of identity also needs \`identityToken\` or \`identityTokenProvider\` (${DOCS}/identify-users).`);
  lines.push("Optional, not a step: `setNotificationHandler` decides how a notification shows while the app is open.");
  lines.push("Optional, not a step: install `@react-native-async-storage/async-storage` if you want the queue of events to survive when the app closes; without it the queue lives in memory.");
  if (state.kind === "expo" && state.facts.expoWeb) lines.push("Optional, not a step: for the web build, run npx @espresso-notify/wizard -i web");
  return { lines, code };
}

// src/spawn.ts
var import_node_child_process = require("node:child_process");
var import_node_crypto = require("node:crypto");
var import_node_os = require("node:os");
var import_node_readline = require("node:readline");

// src/engine/io.ts
var nodeFs = __toESM(require("node:fs"));
var nodePath = __toESM(require("node:path"));
function nodeEngineIo() {
  return {
    fs: nodeFs,
    path: nodePath,
    platform: process.platform,
    sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms))
  };
}

// src/spawn.ts
var WINDOWS_CMD = "C:\\Windows\\System32\\cmd.exe";
var TOOLS = ["npm", "npx", "yarn", "pnpm", "bun", "eas", "pod", "bundle"];
var UnsafeArgument = class extends Error {
  constructor(what) {
    super(what);
    this.name = "UnsafeArgument";
  }
};
var PACKAGE_SPEC = /^(?:@[a-z0-9][a-z0-9._~-]*\/)?[a-z0-9][a-z0-9._~-]*(?:@[A-Za-z0-9._~^*+-]+)?$/;
function packageSpec(spec) {
  if (typeof spec !== "string" || spec.length > 214 || !PACKAGE_SPEC.test(spec)) {
    throw new UnsafeArgument(`"${String(spec).slice(0, 60)}" is not a package name the wizard will pass to a command.`);
  }
  return spec;
}
var SAFE_ARGUMENT = /^[A-Za-z0-9@/._:=~^+,-]+$/;
function invoke(tool, args, platform, env = process.env) {
  if (!TOOLS.includes(tool)) throw new UnsafeArgument(`"${String(tool)}" is not a command the wizard starts.`);
  for (const arg of args) {
    if (typeof arg !== "string" || !SAFE_ARGUMENT.test(arg)) {
      throw new UnsafeArgument(`"${String(arg).slice(0, 60)}" is not an argument the wizard will pass to ${tool}.`);
    }
  }
  if (platform !== "win32") return { file: tool, args: [...args] };
  const comspec = typeof env.ComSpec === "string" ? env.ComSpec.trim() : "";
  const shell = comspec && /^[A-Za-z]:[\\/]|^\\\\/.test(comspec) ? comspec : WINDOWS_CMD;
  const kept = Object.fromEntries(Object.entries(env).filter(([name]) => name.toLowerCase() !== "nodefaultcurrentdirectoryinexepath"));
  return { file: shell, args: ["/d", "/s", "/c", tool, ...args], env: { ...kept, NoDefaultCurrentDirectoryInExePath: "1" } };
}
var TAIL_LINES = 20;
function runChild(io, tool, args, cwd) {
  let invocation;
  try {
    invocation = invoke(tool, args, io.platform, io.env);
  } catch (error) {
    return Promise.resolve({ code: 1, tail: [], startError: error.message });
  }
  return new Promise((resolve) => {
    const lines = [];
    let pending2 = "";
    const keep = (chunk) => {
      pending2 += chunk.toString();
      const parts = pending2.split(/\r?\n/);
      pending2 = parts.pop() ?? "";
      for (const part of parts) lines.push(part);
      if (lines.length > TAIL_LINES * 4) lines.splice(0, lines.length - TAIL_LINES * 2);
    };
    let done = false;
    const finish = (result) => {
      if (done) return;
      done = true;
      if (pending2) lines.push(pending2);
      resolve({ ...result, tail: lines.filter((line2) => line2.trim() !== "").slice(-TAIL_LINES) });
    };
    let child;
    try {
      child = io.spawn(invocation.file, invocation.args, {
        cwd,
        ...invocation.env ? { env: invocation.env } : {},
        shell: false,
        windowsHide: true,
        stdio: ["ignore", "pipe", "pipe"]
      });
    } catch (error) {
      finish({ code: 1, startError: error.message });
      return;
    }
    child.stdout?.on("data", keep);
    child.stderr?.on("data", keep);
    child.on("error", (error) => finish({ code: 1, startError: error.message }));
    child.on("close", (code) => finish({ code: code ?? 1 }));
  });
}
function reportChildFailure(io, what, result) {
  if (result.startError) {
    io.err(`${what} could not start: ${result.startError}
`);
    return;
  }
  io.err(`${what} failed with exit code ${result.code}.
`);
  if (result.tail.length > 0) {
    io.err("Last lines of its output:\n");
    for (const line2 of result.tail) io.err(`  ${line2}
`);
  }
}
var BrowserUrlRefused = class extends Error {
  constructor(why) {
    super(why);
    this.name = "BrowserUrlRefused";
  }
};
var LOOPBACK = /* @__PURE__ */ new Set(["localhost", "127.0.0.1", "[::1]"]);
var SESSION_FRAGMENT = /^#s=[A-Za-z0-9_-]{43}$/;
function checkBrowserUrl(url, panel) {
  let parsed;
  let expected;
  try {
    parsed = new URL(url);
    expected = new URL(panel);
  } catch {
    throw new BrowserUrlRefused("The address to open is not a valid URL.");
  }
  const loopback = LOOPBACK.has(parsed.hostname);
  const same = parsed.origin === expected.origin && parsed.protocol === "https:";
  if (!same && !(loopback && (parsed.protocol === "https:" || parsed.protocol === "http:"))) {
    throw new BrowserUrlRefused("The wizard only opens https addresses of the Espresso Notify dashboard.");
  }
  if (parsed.username || parsed.password || parsed.search || parsed.pathname !== "/cli-auth" || !SESSION_FRAGMENT.test(parsed.hash)) {
    throw new BrowserUrlRefused("The address to open does not have the form <dashboard>/cli-auth#s=<session>.");
  }
  return parsed;
}
function windowsRoot(env) {
  const name = Object.keys(env).find((key) => key.toLowerCase() === "systemroot");
  const value = name === void 0 ? "" : String(env[name] ?? "").trim().replace(/\\+$/, "");
  return /^[A-Za-z]:\\/.test(value) && !/\.\.|["<>|*?\u0000-\u001f]/.test(value) ? value : "C:\\Windows";
}
function openBrowserInvocation(url, platform, panel, env = process.env) {
  const checked = checkBrowserUrl(url, panel).href;
  if (platform === "darwin") return { file: "open", args: [checked] };
  if (platform === "win32") {
    const system = `${windowsRoot(env)}\\System32`;
    const kept = Object.fromEntries(Object.entries(env).filter(([name]) => name.toLowerCase() !== "nodefaultcurrentdirectoryinexepath"));
    return { file: `${system}\\rundll32.exe`, args: ["url.dll,FileProtocolHandler", checked], env: { ...kept, NoDefaultCurrentDirectoryInExePath: "1" }, cwd: system };
  }
  const wsl = Boolean(env.WSL_DISTRO_NAME || env.WSL_INTEROP);
  return { file: wsl ? "wslview" : "xdg-open", args: [checked] };
}
function isInteractive(io) {
  return io.isTTY && !isCi(io.env.CI);
}
function isCi(value) {
  return value !== void 0 && value !== "" && value !== "0" && value.toLowerCase() !== "false";
}
function nodeIo(overrides = {}) {
  const engine = nodeEngineIo();
  let lines;
  const queue = [];
  const waiters = [];
  let closed = false;
  const ask = (question) => {
    process.stdout.write(question);
    if (!lines) {
      lines = (0, import_node_readline.createInterface)({ input: process.stdin });
      lines.on("SIGINT", () => {
        if (process.listenerCount("SIGINT") > 0) process.emit("SIGINT");
        else process.exit(130);
      });
      lines.on("line", (line2) => waiters.length ? waiters.shift()(line2) : queue.push(line2));
      lines.on("close", () => {
        closed = true;
        while (waiters.length) waiters.shift()("");
      });
    }
    if (queue.length) return Promise.resolve(queue.shift());
    if (closed) return Promise.resolve("");
    return new Promise((resolve) => waiters.push(resolve));
  };
  const base = {
    ...engine,
    cwd: process.cwd(),
    env: process.env,
    isTTY: Boolean(process.stdin.isTTY && process.stdout.isTTY),
    out: (text) => void process.stdout.write(text),
    err: (text) => void process.stderr.write(text),
    spawn: import_node_child_process.spawn,
    now: () => Date.now(),
    tmpdir: () => (0, import_node_os.tmpdir)(),
    homedir: () => (0, import_node_os.homedir)(),
    pid: process.pid,
    isAlive: (pid) => {
      try {
        process.kill(pid, 0);
        return true;
      } catch (error) {
        return error.code === "EPERM";
      }
    },
    onInterrupt: (handler) => {
      process.on("SIGINT", handler);
      process.on("SIGTERM", handler);
      return () => {
        process.off("SIGINT", handler);
        process.off("SIGTERM", handler);
      };
    },
    onExit: (handler) => {
      process.on("exit", handler);
      return () => void process.off("exit", handler);
    },
    fetch: (...args) => fetch(...args),
    randomBytes: (size) => (0, import_node_crypto.randomBytes)(size),
    ask,
    confirm: async (question, options) => {
      const hint = options.allowAll ? options.defaultYes ? "[Y/n/a]" : "[y/N/a]" : options.defaultYes ? "[Y/n]" : "[y/N]";
      const answer = (await ask(`${question} ${hint} `)).trim().toLowerCase();
      if (answer === "") return options.defaultYes ? "yes" : "no";
      if (options.allowAll && (answer === "a" || answer === "all")) return "all";
      return answer === "y" || answer === "yes" ? "yes" : "no";
    },
    openBrowser: async () => false
  };
  const merged = { ...base, ...overrides };
  if (!overrides.openBrowser) {
    merged.openBrowser = (url, panel) => new Promise((resolve) => {
      try {
        const invocation = openBrowserInvocation(url, merged.platform, panel, merged.env);
        const child = merged.spawn(invocation.file, invocation.args, {
          shell: false,
          windowsHide: true,
          stdio: ["ignore", "pipe", "pipe"],
          ...invocation.env ? { env: invocation.env } : {},
          ...invocation.cwd ? { cwd: invocation.cwd } : {}
        });
        child.on("error", () => resolve(false));
        child.on("close", (code) => resolve(code === 0));
      } catch {
        resolve(false);
      }
    });
  }
  return merged;
}

// src/detect/fsutil.ts
function readText(io, file) {
  try {
    return io.fs.readFileSync(file).toString("utf8").replace(/^﻿/, "");
  } catch {
    return null;
  }
}
function isFile(io, file) {
  try {
    return io.fs.statSync(file).isFile();
  } catch {
    return false;
  }
}
function isDir(io, dir) {
  try {
    return io.fs.statSync(dir).isDirectory();
  } catch {
    return false;
  }
}
function listDir(io, dir) {
  try {
    return io.fs.readdirSync(dir, { withFileTypes: true }).map((entry) => ({ name: entry.name, directory: entry.isDirectory() }));
  } catch {
    return [];
  }
}
function readPackage(io, dir) {
  const text = readText(io, io.path.join(dir, "package.json"));
  if (text === null) return null;
  try {
    const parsed = JSON.parse(text);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}
function allDependencies(pkg) {
  return { ...pkg.devDependencies ?? {}, ...pkg.dependencies ?? {} };
}
function real(io, file) {
  try {
    return io.fs.realpathSync(file);
  } catch {
    return file;
  }
}
function isInsideReal(io, parent, child) {
  return isInside(io, real(io, io.path.resolve(parent)), real(io, io.path.resolve(child)));
}
function isInside(io, parent, child) {
  const rel5 = io.path.relative(io.path.resolve(parent), io.path.resolve(child));
  return rel5 === "" || !rel5.startsWith("..") && !io.path.isAbsolute(rel5);
}

// src/engine/json-insert.ts
var nodePath2 = __toESM(require("node:path"));

// src/engine/splice.ts
var SpliceError = class extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
    this.name = "SpliceError";
  }
};
function detectEol(text) {
  const crlf = (text.match(/\r\n/g) || []).length;
  const lf = (text.match(/\n/g) || []).length - crlf;
  return crlf > lf ? "\r\n" : "\n";
}
function neighborEol(text, at) {
  const eolEndingAt = (newline) => newline > 0 && text[newline - 1] === "\r" ? "\r\n" : "\n";
  if (at > 0 && text[at - 1] === "\n") return eolEndingAt(at - 1);
  const next = text.indexOf("\n", at);
  if (next >= 0) return eolEndingAt(next);
  const previous = text.lastIndexOf("\n", at - 1);
  if (previous >= 0) return eolEndingAt(previous);
  return detectEol(text);
}
function withEol(text, eol) {
  return text.replace(/\r?\n/g, eol);
}
function byteOffset(text, charIndex) {
  return Buffer.byteLength(text.slice(0, charIndex), "utf8");
}
function insertionAt(text, at, block, why) {
  const floor = text.startsWith("\uFEFF") ? 1 : 0;
  const point = Math.max(at, floor);
  if (point > text.length) throw new SpliceError("OutOfRange", `The insertion point ${at} is past the end of the text.`);
  const eol = neighborEol(text, point);
  const lines = withEol(block, eol);
  const startsLine = point === floor || text[point - 1] === "\n";
  let inserted;
  if (startsLine) inserted = lines + eol;
  else if (point === text.length && text.endsWith("\r")) throw new SpliceError("LoneCr", "The text ends with a bare carriage return: a line break added after it would join it into one.");
  else if (point === text.length) inserted = eol + lines;
  else throw new SpliceError("MidLine", "A block goes in as whole lines, not inside a line.");
  const where = byteOffset(text, point);
  return { start: where, end: where, text: inserted, why };
}
var byteLength = (text) => Buffer.byteLength(text, "utf8");
function ordered(original, splices) {
  for (const s of splices) {
    if (!Number.isInteger(s.start) || !Number.isInteger(s.end) || s.start < 0 || s.end < s.start || s.end > original.length) {
      throw new SpliceError("OutOfRange", `The range ${s.start}-${s.end} is not inside the ${original.length} bytes of the file.`);
    }
  }
  const sorted = [...splices].sort((a, b) => a.start - b.start || a.end - b.end);
  for (let i = 1; i < sorted.length; i += 1) {
    if (sorted[i].start < sorted[i - 1].end) {
      throw new SpliceError("Overlap", `The ranges ${sorted[i - 1].start}-${sorted[i - 1].end} and ${sorted[i].start}-${sorted[i].end} cross.`);
    }
  }
  return sorted;
}
function verifySplices(original, result, splices) {
  const sorted = ordered(original, splices);
  let from = 0;
  let to = 0;
  const same = (a, b, length) => {
    if (b + length > result.length) return false;
    for (let i = 0; i < length; i += 1) if (original[a + i] !== result[b + i]) return false;
    return true;
  };
  for (const s of sorted) {
    const gap = s.start - from;
    if (!same(from, to, gap)) throw new SpliceError("Mismatch", `The bytes before ${s.start} are not the ones the file had.`);
    to += gap + byteLength(s.text);
    from = s.end;
  }
  const tail = original.length - from;
  if (to + tail !== result.length || !same(from, to, tail)) {
    throw new SpliceError("Mismatch", "The bytes after the last change are not the ones the file had.");
  }
}
function applySplices(original, splices) {
  const sorted = ordered(original, splices);
  const parts = [];
  let from = 0;
  for (const s of sorted) {
    parts.push(original.subarray(from, s.start), Buffer.from(s.text, "utf8"));
    from = s.end;
  }
  parts.push(original.subarray(from));
  const result = Buffer.concat(parts);
  verifySplices(original, result, sorted);
  return result;
}
var CONTEXT = 3;
function linesOf(text) {
  return text.match(/[^\n]*\n|[^\n]+/g) ?? [];
}
function changesOf(oldText, original, sorted) {
  const oldLines = linesOf(oldText);
  const starts = [];
  let offset = 0;
  for (const line2 of oldLines) {
    starts.push(offset);
    offset += line2.length;
  }
  const charAt = (byte) => original.subarray(0, byte).toString("utf8").length;
  const lineOf = (char) => {
    let found = 0;
    for (let i = 0; i < starts.length; i += 1) if (starts[i] <= char) found = i;
    return char >= oldText.length && oldText.endsWith("\n") ? oldLines.length : found;
  };
  const regions = [];
  for (const s of sorted) {
    const start2 = charAt(s.start);
    const end = charAt(s.end);
    const lo = lineOf(start2);
    const startsLine = start2 === 0 || oldText[start2 - 1] === "\n";
    let hi;
    if (start2 === end && startsLine && (s.text === "" || s.text.endsWith("\n"))) hi = lo;
    else hi = Math.min(oldLines.length, start2 === end ? lo + 1 : lineOf(end - 1) + 1);
    const last = regions[regions.length - 1];
    if (last && lo <= last.hi) {
      last.hi = Math.max(last.hi, hi);
      last.parts.push({ start: start2, end, text: s.text });
    } else {
      regions.push({ lo, hi, parts: [{ start: start2, end, text: s.text }] });
    }
  }
  const changes = [];
  for (const region of regions) {
    const regionStart = region.lo < starts.length ? starts[region.lo] : oldText.length;
    const regionEnd = region.hi < starts.length ? starts[region.hi] : oldText.length;
    let newText = "";
    let at = regionStart;
    for (const part of region.parts) {
      newText += oldText.slice(at, part.start) + part.text;
      at = part.end;
    }
    newText += oldText.slice(at, regionEnd);
    const removed = oldLines.slice(region.lo, region.hi);
    const added = linesOf(newText);
    let head = 0;
    while (head < removed.length && head < added.length && removed[head] === added[head]) head += 1;
    let tail = 0;
    while (tail < removed.length - head && tail < added.length - head && removed[removed.length - 1 - tail] === added[added.length - 1 - tail]) tail += 1;
    if (head === removed.length && head === added.length) continue;
    changes.push({ from: region.lo + head, removed: removed.slice(head, removed.length - tail), added: added.slice(head, added.length - tail) });
  }
  return changes;
}
var NO_EOL = "\\ No newline at end of file";
function shown(marker, line2) {
  const body = `${marker}${line2.endsWith("\n") ? line2.slice(0, -1) : line2}`;
  return line2.endsWith("\n") ? [body] : [body, NO_EOL];
}
var range = (start2, count) => count === 1 ? `${start2}` : `${start2},${count}`;
function diffFromSplices(path, original, splices) {
  const sorted = ordered(original, splices);
  const oldText = original.toString("utf8");
  const oldLines = linesOf(oldText);
  const changes = changesOf(oldText, original, sorted);
  if (changes.length === 0) return "";
  const groups = [];
  for (const change of changes) {
    const group = groups[groups.length - 1];
    const previous = group?.[group.length - 1];
    if (group && previous && change.from - (previous.from + previous.removed.length) <= 2 * CONTEXT) group.push(change);
    else groups.push([change]);
  }
  const out = [`--- a/${path}`, `+++ b/${path}`];
  let shift = 0;
  for (const group of groups) {
    const first = group[0];
    const last = group[group.length - 1];
    const begin = Math.max(0, first.from - CONTEXT);
    const finish = Math.min(oldLines.length, last.from + last.removed.length + CONTEXT);
    const body = [];
    let oldCount = 0;
    let newCount = 0;
    let cursor = begin;
    const context = (until) => {
      for (; cursor < until; cursor += 1) {
        body.push(...shown(" ", oldLines[cursor]));
        oldCount += 1;
        newCount += 1;
      }
    };
    for (const change of group) {
      context(change.from);
      for (const line2 of change.removed) body.push(...shown("-", line2));
      for (const line2 of change.added) body.push(...shown("+", line2));
      oldCount += change.removed.length;
      newCount += change.added.length;
      cursor = change.from + change.removed.length;
    }
    context(finish);
    const oldStart = oldCount === 0 ? begin : begin + 1;
    const newStart = newCount === 0 ? begin + shift : begin + shift + 1;
    out.push(`@@ -${range(oldStart, oldCount)} +${range(newStart, newCount)} @@`, ...body);
    shift += group.reduce((sum, change) => sum + change.added.length - change.removed.length, 0);
  }
  return `${out.join("\n")}
`;
}

// src/engine/json-insert.ts
var PLUGIN = "@espresso-notify/react-native";
function parseJson(text) {
  return JSON.parse(String(text).replace(/^﻿/, ""));
}
function jsonStyle(text) {
  const body = text.replace(/^﻿/, "");
  const indent = /^([ \t]+)"/m.exec(body);
  return {
    indent: indent ? indent[1] : "  ",
    newline: /\n$/.test(body),
    eol: detectEol(body),
    bom: text.startsWith("\uFEFF") ? "\uFEFF" : ""
  };
}
function isEspressoPlugin(entry, pathModule = nodePath2) {
  const specifier = Array.isArray(entry) ? entry[0] : entry;
  if (typeof specifier !== "string" || !specifier.trim()) return false;
  let name = nodePath2.posix.normalize(pathModule.normalize(specifier.trim()).replace(/\\/g, "/"));
  const modules = name.lastIndexOf("node_modules/");
  if (modules >= 0) name = name.slice(modules + "node_modules/".length);
  name = name.replace(/^\.\//, "").replace(/\/+$/, "").replace(/\/app\.plugin(?:\.js)?$/, "");
  return name === PLUGIN;
}
var specifierOf = (entry) => Array.isArray(entry) ? entry[0] : entry;
function pluginCounts(entry, platform, pathModule = nodePath2) {
  if (!isEspressoPlugin(entry, pathModule)) return false;
  return platform === "win32" || !String(specifierOf(entry)).includes("\\");
}
function findFile(entries, wanted) {
  for (const name of wanted) {
    const hit = entries.find((entry) => !entry.directory && entry.name === name) || entries.find((entry) => !entry.directory && entry.name.toLowerCase() === name);
    if (hit) return hit.name;
  }
  return void 0;
}
function findFolder(entries, wanted) {
  const hit = entries.find((entry) => entry.directory && entry.name.toLowerCase() === wanted);
  return hit ? hit.name : void 0;
}
function relaxedJson(text) {
  let stripped = "";
  for (let i = 0; i < text.length; ) {
    const c = text[i];
    if (c === '"') {
      let j = i + 1;
      while (j < text.length && text[j] !== '"') j += text[j] === "\\" ? 2 : 1;
      stripped += text.slice(i, j + 1);
      i = j + 1;
    } else if (c === "/" && text[i + 1] === "/") {
      while (i < text.length && text[i] !== "\n") i += 1;
    } else if (c === "/" && text[i + 1] === "*") {
      const end = text.indexOf("*/", i + 2);
      stripped += " ";
      i = end < 0 ? text.length : end + 2;
    } else {
      stripped += c;
      i += 1;
    }
  }
  let result = "";
  for (let i = 0; i < stripped.length; ) {
    const c = stripped[i];
    if (c === '"') {
      let j = i + 1;
      while (j < stripped.length && stripped[j] !== '"') j += stripped[j] === "\\" ? 2 : 1;
      result += stripped.slice(i, j + 1);
      i = j + 1;
    } else if (c === "," && /^\s*[}\]]/.test(stripped.slice(i + 1))) {
      i += 1;
    } else {
      result += c;
      i += 1;
    }
  }
  return result;
}
function isJson5Like(text) {
  try {
    parseJson(relaxedJson(text));
    return true;
  } catch {
    return false;
  }
}
function scanJson(text) {
  let i = 0;
  const skipSpace = () => {
    while (i < text.length && " 	\r\n".includes(text[i])) i += 1;
  };
  const skipString = () => {
    i += 1;
    while (i < text.length && text[i] !== '"') i += text[i] === "\\" ? 2 : 1;
    i += 1;
  };
  const readValue = () => {
    skipSpace();
    const start2 = i;
    const c = text[i];
    if (c === "{" || c === "[") {
      const type = c === "{" ? "object" : "array";
      const members = [];
      const elements = [];
      i += 1;
      skipSpace();
      if (text[i] === (c === "{" ? "}" : "]")) {
        i += 1;
        return { type, start: start2, end: i, members, elements };
      }
      i = start2 + 1;
      for (; ; ) {
        const from = i;
        skipSpace();
        if (c === "{") {
          const keyStart = i;
          skipString();
          const keyEnd = i;
          skipSpace();
          i += 1;
          const value = readValue();
          members.push({ key: JSON.parse(text.slice(keyStart, keyEnd)), from, keyStart, keyEnd, value, between: text.slice(keyEnd, value.start) });
        } else {
          const value = readValue();
          elements.push({ from, value });
        }
        skipSpace();
        const delimiter = text[i];
        i += 1;
        if (delimiter !== ",") return { type, start: start2, end: i, members, elements };
      }
    }
    if (c === '"') skipString();
    else while (i < text.length && !" 	\r\n,]}".includes(text[i])) i += 1;
    return { type: "value", start: start2, end: i, members: [], elements: [] };
  };
  return readValue();
}
var lastLine = (space) => space.slice(space.lastIndexOf("\n") + 1);
function insertPlugin(text, name, scan3) {
  const bom = text.startsWith("\uFEFF") ? "\uFEFF" : "";
  const body = text.slice(bom.length);
  let expected;
  let root;
  try {
    expected = JSON.parse(body);
    root = scan3(body);
  } catch {
    return { problem: "is not valid JSON" };
  }
  if (expected === null || typeof expected !== "object") return { problem: "does not hold a JSON object (it is a plain value)" };
  if (Array.isArray(expected)) return { problem: "holds a JSON array, not an object" };
  const only = (node2, key) => node2.members.filter((member) => member.key === key);
  const wrappers = only(root, "expo");
  if (wrappers.length > 1) return { problem: 'writes the key "expo" twice' };
  const hasExpo = wrappers.length === 1 && expected.expo !== null;
  if (hasExpo && (typeof expected.expo !== "object" || Array.isArray(expected.expo))) return { problem: 'has an "expo" that is not an object' };
  const wrapped = hasExpo;
  const target = wrapped ? expected.expo : expected;
  const node = wrapped ? wrappers[0].value : root;
  const lists = only(node, "plugins");
  if (lists.length > 1) return { problem: 'writes the key "plugins" twice' };
  if (lists.length === 1 && !Array.isArray(target.plugins)) return { problem: 'has a "plugins" that is not a list' };
  const eol = detectEol(body);
  const unit = jsonStyle(text).indent;
  const quoted2 = JSON.stringify(name);
  let at;
  let insertion;
  if (lists.length === 1) {
    const list = lists[0].value;
    if (list.elements.length > 0) {
      const last = list.elements[list.elements.length - 1];
      const lead = body.slice(last.from, last.value.start);
      at = last.value.end;
      insertion = `,${list.elements.length === 1 && lead === "" ? " " : lead}${quoted2}`;
    } else {
      const inside = body.slice(list.start + 1, list.end - 1);
      at = list.start + 1;
      insertion = inside.includes("\n") ? `${eol}${lastLine(inside)}${unit}${quoted2}` : quoted2;
    }
  } else if (node.members.length > 0) {
    const last = node.members[node.members.length - 1];
    const lead = body.slice(last.from, last.keyStart);
    const indent = lastLine(lead);
    const list = lead.includes("\n") ? `[${eol}${indent}${unit}${quoted2}${eol}${indent}]` : `[${quoted2}]`;
    at = last.value.end;
    insertion = `,${lead.includes("\n") ? eol + indent : lead}"plugins"${last.between}${list}`;
  } else {
    const inside = body.slice(node.start + 1, node.end - 1);
    const indent = lastLine(inside) + unit;
    at = node.start + 1;
    insertion = inside.includes("\n") ? `${eol}${indent}"plugins": [${eol}${indent}${unit}${quoted2}${eol}${indent}]` : `"plugins": [${quoted2}]`;
  }
  target.plugins = [...Array.isArray(target.plugins) ? target.plugins : [], name];
  const result = body.slice(0, at) + insertion + body.slice(at);
  try {
    if (JSON.stringify(JSON.parse(result)) !== JSON.stringify(expected)) throw new Error("differs");
  } catch {
    return { problem: "has a layout the wizard cannot extend without risking a change to your values" };
  }
  return { text: bom + result };
}
function addPluginsToJsonText(text, names = [PLUGIN], scan3 = scanJson) {
  let current = text;
  for (const name of names) {
    const step = insertPlugin(current, name, scan3);
    if ("problem" in step) return step;
    current = step.text;
  }
  return { text: current };
}
function removePluginFromJsonText(text, file = "") {
  const manual13 = (why) => ({ kind: "manual", why: `${file || "The file"} ${why}`, snippet: JSON.stringify(PLUGIN), file });
  const bom = text.startsWith("\uFEFF") ? "\uFEFF" : "";
  const body = text.slice(bom.length);
  let parsed;
  let root;
  try {
    parsed = JSON.parse(body);
    root = scanJson(body);
  } catch {
    return manual13("is not valid JSON");
  }
  if (parsed === null || typeof parsed !== "object") return manual13("does not hold a JSON object (it is a plain value)");
  if (Array.isArray(parsed)) return manual13("holds a JSON array, not an object");
  const wrappers = root.members.filter((member2) => member2.key === "expo");
  if (wrappers.length > 1) return manual13('writes the key "expo" twice');
  const wrapped = wrappers.length === 1 && parsed.expo !== null;
  if (wrapped && (typeof parsed.expo !== "object" || Array.isArray(parsed.expo))) return manual13('has an "expo" that is not an object');
  const node = wrapped ? wrappers[0].value : root;
  const target = wrapped ? parsed.expo : parsed;
  const members = node.members.filter((member2) => member2.key === "plugins");
  if (members.length === 0) return { kind: "already", why: "The plugin is not listed." };
  if (members.length > 1) return manual13('writes the key "plugins" twice');
  if (!Array.isArray(target.plugins)) return manual13('has a "plugins" that is not a list');
  const member = members[0];
  const list = member.value;
  const quoted2 = JSON.stringify(PLUGIN);
  let index = -1;
  list.elements.forEach((element, i) => {
    if (body.slice(element.value.start, element.value.end) === quoted2) index = i;
  });
  if (index < 0) return { kind: "already", why: "The plugin is not listed in the way the wizard writes it." };
  const count = list.elements.length;
  const lead = body.slice(member.from, member.keyStart);
  const listText = body.slice(list.start, list.end);
  const closing2 = /^\[\r?\n[ \t]*"[^"]*"\r?\n([ \t]*)\]$/.exec(listText);
  const createdShape = count === 1 && (lead.includes("\n") ? closing2 !== null && listText.includes(quoted2) && closing2[1] === lastLine(lead) : listText === `[${quoted2}]`);
  let from;
  let to;
  let wholeMember = false;
  if (createdShape) {
    wholeMember = true;
    const at = node.members.indexOf(member);
    if (at > 0) {
      from = node.members[at - 1].value.end;
      to = member.value.end;
    } else if (node.members.length === 1) {
      from = node.start + 1;
      to = member.value.end;
    } else {
      from = member.from;
      to = node.members[1].from;
    }
  } else if (count === 1) {
    from = list.start + 1;
    to = list.elements[0].value.end;
  } else if (index > 0) {
    from = list.elements[index - 1].value.end;
    to = list.elements[index].value.end;
  } else {
    from = list.elements[0].value.start;
    to = list.elements[1].value.start;
  }
  const expected = JSON.parse(body);
  const expectedTarget = wrapped ? expected.expo : expected;
  if (wholeMember) delete expectedTarget.plugins;
  else expectedTarget.plugins.splice(index, 1);
  const result = body.slice(0, from) + body.slice(to);
  try {
    if (JSON.stringify(JSON.parse(result)) !== JSON.stringify(expected)) throw new Error("differs");
  } catch {
    return manual13("has a layout the wizard cannot shorten without risking a change to your values");
  }
  const splice = {
    start: byteOffset(text, bom.length + from),
    end: byteOffset(text, bom.length + to),
    text: "",
    why: wholeMember ? 'remove the "plugins" key the wizard added' : "remove the plugin the wizard added"
  };
  return { kind: "edit", splices: [splice] };
}

// src/detect/manager.ts
var LOCKS = [
  { file: "package-lock.json", manager: "npm" },
  { file: "yarn.lock", manager: "yarn" },
  { file: "pnpm-lock.yaml", manager: "pnpm" },
  { file: "bun.lock", manager: "bun" },
  { file: "bun.lockb", manager: "bun" }
];
function fromPackageManagerField(value) {
  const match = /^(npm|yarn|pnpm|bun)(?:@|$)/.exec(String(value ?? ""));
  return match ? match[1] : null;
}
function findManager(io, appRoot) {
  let dir = io.path.resolve(appRoot);
  for (; ; ) {
    const entries = listDir(io, dir);
    const locks = LOCKS.filter((lock) => findFile(entries, [lock.file]) !== void 0 && isFile(io, io.path.join(dir, lock.file)));
    const declared = fromPackageManagerField(readPackage(io, dir)?.packageManager);
    const managers = [...new Set(locks.map((lock) => lock.manager))];
    if (managers.length === 1) return { kind: "found", manager: managers[0], source: locks[0].file };
    if (managers.length > 1) {
      if (declared && managers.includes(declared)) return { kind: "found", manager: declared, source: "packageManager" };
      return { kind: "ambiguous", managers, files: locks.map((lock) => lock.file) };
    }
    if (declared) return { kind: "found", manager: declared, source: "packageManager" };
    const parent = io.path.dirname(dir);
    if (parent === dir) return { kind: "none" };
    dir = parent;
  }
}

// src/detect/versions.ts
var EXPO_FLOOR = 53;
var RN_FLOOR = { major: 0, minor: 79 };
function majorFromRange(range2) {
  const match = /^[\^~=]?\s*v?(\d+)(?:\.(?:\d+|[xX*])){0,2}(?:-[\w.]+)?$/.exec(String(range2 ?? "").trim());
  return match ? parseInt(match[1], 10) : null;
}
function reactNativeFromRange(range2) {
  const match = /^[\^~=]?\s*v?(\d+)\.(\d+)(?:\.(?:\d+|[xX*]))?(?:-[\w.]+)?$/.exec(String(range2 ?? "").trim());
  if (!match) return null;
  return { major: parseInt(match[1], 10), minor: parseInt(match[2], 10), version: String(range2).trim(), source: "range" };
}
function installedVersion(io, appRoot, name) {
  let dir = io.path.resolve(appRoot);
  for (; ; ) {
    const text = readText(io, io.path.join(dir, "node_modules", name, "package.json"));
    if (text !== null) {
      try {
        const match = /^(\d+)\.(\d+)/.exec(String(JSON.parse(text).version));
        if (match) return { major: parseInt(match[1], 10), minor: parseInt(match[2], 10), version: String(JSON.parse(text).version), source: "installed" };
      } catch {
      }
    }
    const parent = io.path.dirname(dir);
    if (parent === dir) return null;
    dir = parent;
  }
}
function expoSdkMajor(io, appRoot, range2) {
  return installedVersion(io, appRoot, "expo")?.major ?? majorFromRange(range2);
}
function reactNativeVersion(io, appRoot, range2) {
  return installedVersion(io, appRoot, "react-native") ?? reactNativeFromRange(range2);
}
var belowReactNativeFloor = (version) => version.major < RN_FLOOR.major || version.major === RN_FLOOR.major && version.minor < RN_FLOOR.minor;

// src/web/safe-path.ts
var import_node_path = __toESM(require("node:path"));

// src/engine/writer.ts
var import_node_crypto2 = require("node:crypto");
var WriteError = class extends Error {
  constructor(code, file, message, reason) {
    super(message);
    this.code = code;
    this.file = file;
    this.reason = reason;
    this.name = "WriteError";
  }
};
var RENAME_RETRY_WAITS_MS = [50, 100, 200];
var codeOf = (error) => String(error?.code ?? "");
var reasonOf = (error) => codeOf(error) || (error instanceof Error ? error.message : String(error));
async function writeFileAtomic(io, file, bytes, options) {
  const { fs, path } = io;
  const target = assertWithin(io, options.root, file);
  let mode = options.mode;
  try {
    const stat = fs.statSync(target);
    if (!stat.isFile()) throw new WriteError("Failed", file, `${file} is not a regular file.`);
    if ((stat.mode & 146) === 0) throw new WriteError("ReadOnly", file, `${file} is read-only.`);
    mode ??= stat.mode & 4095;
  } catch (error) {
    if (error instanceof WriteError) throw error;
    if (codeOf(error) !== "ENOENT") throw new WriteError("Failed", file, `Could not look at ${file} (${reasonOf(error)}).`, reasonOf(error));
  }
  const temporary = path.join(path.dirname(target), `.espresso-${(0, import_node_crypto2.randomBytes)(6).toString("hex")}.tmp`);
  try {
    fs.writeFileSync(temporary, bytes, { flag: "wx" });
    if (mode !== void 0) fs.chmodSync(temporary, mode);
    const retry = io.platform === "win32";
    for (let attempt = 0; ; attempt += 1) {
      try {
        assertWithin(io, options.root, file);
        fs.renameSync(temporary, target);
        return;
      } catch (error) {
        const busy = codeOf(error) === "EPERM" || codeOf(error) === "EBUSY";
        if (!retry || !busy) throw error;
        if (attempt >= RENAME_RETRY_WAITS_MS.length) {
          throw new WriteError("Busy", file, `${file} is held by another program (${codeOf(error)}); close it and run the wizard again.`, codeOf(error));
        }
        await io.sleep(RENAME_RETRY_WAITS_MS[attempt]);
      }
    }
  } catch (error) {
    try {
      fs.unlinkSync(temporary);
    } catch {
    }
    if (error instanceof WriteError) throw error;
    const code = codeOf(error);
    if (code === "EACCES" || code === "EROFS") throw new WriteError("ReadOnly", file, `${file} cannot be written (${code}).`, code);
    throw new WriteError("Failed", file, `Could not write ${file} (${reasonOf(error)}).`, reasonOf(error));
  }
}

// src/engine/contain.ts
var codeOf2 = (error) => String(error?.code ?? "");
function resolveWithin(io, root, file) {
  const { fs, path } = io;
  let realRoot;
  try {
    realRoot = fs.realpathSync(root);
  } catch {
    return { ok: false, reason: "unreadable" };
  }
  const absolute = path.resolve(root, file);
  const under = (base) => {
    const rel6 = path.relative(path.resolve(base), absolute);
    return rel6 === "" || rel6 !== ".." && !rel6.startsWith(`..${path.sep}`) && !path.isAbsolute(rel6) ? rel6 : null;
  };
  const rel5 = under(root) ?? under(realRoot);
  if (rel5 === null) return { ok: false, reason: "outside" };
  let current = realRoot;
  const segments = rel5 === "" ? [] : rel5.split(path.sep).filter((segment) => segment !== "" && segment !== ".");
  let missing = false;
  for (const segment of segments) {
    current = path.join(current, segment);
    if (missing) continue;
    try {
      if (fs.lstatSync(current).isSymbolicLink()) return { ok: false, reason: "symlink" };
    } catch (error) {
      const code = codeOf2(error);
      if (code === "ENOENT") missing = true;
      else if (code !== "ENOTDIR") return { ok: false, reason: "unreadable" };
    }
  }
  return { ok: true, real: current };
}
function assertWithin(io, root, file) {
  const result = resolveWithin(io, root, file);
  if (result.ok) return result.real;
  if (result.reason === "outside") throw new WriteError("Failed", file, `${file} is outside the app folder, so the wizard did not write it.`, "outside");
  if (result.reason === "symlink") throw new WriteError("Failed", file, `${file} is, or is inside, a symbolic link, so the wizard did not write it.`, "symlink");
  throw new WriteError("Failed", file, `Could not check where ${file} is (the app folder cannot be read).`, "unreadable");
}

// src/js/root-component.ts
var import_parser = __toESM(require_lib());

// src/engine/marks.ts
var import_node_crypto3 = require("node:crypto");
var TAG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
var MarkError = class extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
    this.name = "MarkError";
  }
};
function markHash(body) {
  const normalized = body.split(/\r\n|\r|\n/).map((line2) => line2.trim()).filter((line2) => line2 !== "").join("\n");
  return (0, import_node_crypto3.createHash)("sha256").update(normalized, "utf8").digest("hex").slice(0, 12);
}
function commentLine(comment, text, indent = "") {
  if (comment === "<!--") return `${indent}<!-- ${text} -->`;
  if (comment === "{/*") return `${indent}{/* ${text} */}`;
  return `${indent}${comment} ${text}`;
}
function createdHeader(comment, body, dirNew) {
  return commentLine(comment, `@espresso-notify created sha:${markHash(body)} dir:${dirNew ? "new" : "existing"}`);
}
var MARK_START = /^[ \t]*(\/\/|#|<!--|\{\/\*)[ \t]*@espresso-notify (begin|end|created)(?![\w-])(.*)$/;
function readMark(line2) {
  const start2 = MARK_START.exec(line2);
  if (!start2) return null;
  const comment = start2[1];
  const kind = start2[2];
  let rest = start2[3].replace(/[ \t]+$/, "");
  let closed = true;
  if (comment === "<!--") {
    closed = rest.endsWith("-->");
    if (closed) rest = rest.slice(0, -3).replace(/[ \t]+$/, "");
  } else if (comment === "{/*") {
    closed = rest.endsWith("*/}");
    if (closed) rest = rest.slice(0, -3).replace(/[ \t]+$/, "");
  } else if (rest.includes("-->")) {
    closed = false;
  }
  const bad2 = { kind, comment, bad: true };
  if (!closed) return bad2;
  if (kind === "begin") {
    const m2 = /^ ([a-z0-9]+(?:-[a-z0-9]+)*) sha:([0-9a-f]{12})(?: was:((?:[0-9a-f]{2})+))?$/.exec(rest);
    return m2 ? { kind, comment, tag: m2[1], sha: m2[2], ...m2[3] !== void 0 ? { was: Buffer.from(m2[3], "hex").toString("utf8") } : {}, bad: false } : bad2;
  }
  if (kind === "end") {
    const m2 = /^ ([a-z0-9]+(?:-[a-z0-9]+)*)$/.exec(rest);
    return m2 ? { kind, comment, tag: m2[1], bad: false } : bad2;
  }
  const m = /^ sha:([0-9a-f]{12}) dir:(new|existing)$/.exec(rest);
  return m ? { kind, comment, sha: m[1], dir: m[2], bad: false } : bad2;
}
function linesWithOffsets(text) {
  const lines = [];
  let offset = 0;
  for (const raw of text.match(/[^\n]*\n|[^\n]+/g) ?? []) {
    const skip = offset === 0 && raw.startsWith("\uFEFF") ? 1 : 0;
    lines.push({ text: raw.slice(skip).replace(/\r?\n$/, ""), start: offset + skip, end: offset + raw.length, number: lines.length + 1 });
    offset += raw.length;
  }
  return lines;
}
function parseCreatedHeader(text) {
  for (const line2 of linesWithOffsets(text)) {
    const mark = readMark(line2.text);
    if (!mark || mark.kind !== "created") continue;
    if (mark.bad) throw new MarkError("MalformedHeader", `Line ${line2.number} starts an @espresso-notify header but is not written the way the wizard writes it.`);
    return { sha: mark.sha, dir: mark.dir, intact: markHash(text.slice(line2.end)) === mark.sha, start: line2.start, end: line2.end };
  }
  return null;
}
function findBlocks(text, comment) {
  const malformed = [];
  const spoiled = /* @__PURE__ */ new Set();
  const finished = [];
  const open = [];
  const problem = (kind, line2, tag) => {
    malformed.push(tag === void 0 ? { kind, line: line2.number } : { kind, tag, line: line2.number });
    if (tag !== void 0) spoiled.add(tag);
  };
  for (const line2 of linesWithOffsets(text)) {
    const mark = readMark(line2.text);
    if (!mark || mark.kind === "created" || comment && mark.comment !== comment) continue;
    if (mark.bad) {
      problem("bad-mark", line2);
    } else if (mark.kind === "begin") {
      if (open.length > 0) {
        for (const outer of open) {
          outer.nested = true;
          problem("nested", outer.line, outer.tag);
        }
        problem("nested", line2, mark.tag);
      }
      open.push({ tag: mark.tag, sha: mark.sha, ...mark.was !== void 0 ? { was: mark.was } : {}, line: line2, bodyStart: line2.end, nested: open.length > 0 });
    } else {
      const top = open.pop();
      if (!top) {
        problem("orphan-end", line2, mark.tag);
      } else if (top.tag !== mark.tag) {
        problem("mismatched-end", line2, mark.tag);
        problem("mismatched-end", top.line, top.tag);
      } else if (!top.nested) {
        const body = text.slice(top.bodyStart, line2.start);
        const bodyHash = markHash(body);
        finished.push({ tag: top.tag, sha: top.sha, start: top.line.start, end: line2.end, body, bodyHash, intact: bodyHash === top.sha, line: top.line.number, ...top.was !== void 0 ? { was: top.was } : {} });
      }
    }
  }
  for (const left of open) problem("unclosed", left.line, left.tag);
  const count = /* @__PURE__ */ new Map();
  for (const block of finished) count.set(block.tag, (count.get(block.tag) ?? 0) + 1);
  for (const block of finished) {
    if ((count.get(block.tag) ?? 0) > 1 && !malformed.some((p) => p.kind === "duplicate-tag" && p.tag === block.tag)) {
      malformed.push({ kind: "duplicate-tag", tag: block.tag, line: block.line });
      spoiled.add(block.tag);
    }
  }
  malformed.sort((a, b) => a.line - b.line);
  return { blocks: finished.filter((block) => !spoiled.has(block.tag)).sort((a, b) => a.start - b.start), malformed };
}
var SCAN_SKIP_FOLDERS = ["node_modules", ".git", "Pods", "build", ".gradle", "DerivedData", ".expo", "dist", ".espresso-notify-backup"];
var SCAN_EXTENSIONS = [".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs", ".astro", ".swift", ".m", ".mm", ".h", ".gradle", ".kts", ".plist", ".entitlements", ".xml", ".pbxproj"];
var MAX_SCAN_FILE_BYTES = 1024 * 1024;
var MAX_SCAN_FILES = 5e4;
var skipFolders = new Set(SCAN_SKIP_FOLDERS.map((name) => name.toLowerCase()));
var extensions = new Set(SCAN_EXTENSIONS);
function readsAsText(bytes) {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return null;
  }
}
async function scanMarks(io, root) {
  const { fs, path } = io;
  let realRoot = root;
  try {
    realRoot = fs.realpathSync(root);
  } catch {
  }
  const found = [];
  const seen = /* @__PURE__ */ new Set();
  let visited = 0;
  const inspect = (file) => {
    if (seen.has(file)) return;
    seen.add(file);
    const name = path.basename(file);
    const extension = path.extname(name).toLowerCase();
    if (!extensions.has(extension) && name !== "Podfile") return;
    let bytes;
    try {
      if (fs.statSync(file).size > MAX_SCAN_FILE_BYTES) return;
      bytes = fs.readFileSync(file);
    } catch (error) {
      throw new MarkError("Unreadable", `Could not read ${file} (${error.code ?? "error"}).`);
    }
    if (bytes.length > MAX_SCAN_FILE_BYTES) return;
    const text = readsAsText(bytes);
    if (text === null || !text.includes("@espresso-notify ")) return;
    const { blocks, malformed } = findBlocks(text);
    let created;
    try {
      created = parseCreatedHeader(text) ?? void 0;
    } catch (error) {
      const line2 = /^Line (\d+)/.exec(error.message);
      malformed.push({ kind: "bad-header", line: line2 ? Number(line2[1]) : 1 });
    }
    if (blocks.length === 0 && malformed.length === 0 && !created) return;
    found.push({ path: file, rel: path.relative(root, file), blocks, ...created ? { created } : {}, malformed });
  };
  const walk2 = (folder) => {
    let entries;
    try {
      entries = fs.readdirSync(folder, { withFileTypes: true });
    } catch (error) {
      throw new MarkError("Unreadable", `Could not read the folder ${folder} (${error.code ?? "error"}).`);
    }
    for (const entry of [...entries].sort((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0)) {
      const full = path.join(folder, entry.name);
      if (entry.isDirectory()) {
        if (!skipFolders.has(entry.name.toLowerCase())) walk2(full);
        continue;
      }
      visited += 1;
      if (visited > MAX_SCAN_FILES) {
        throw new MarkError("TooManyFiles", `More than ${MAX_SCAN_FILES} files under ${root}. Run the wizard in the folder of the app or give it with --app.`);
      }
      if (entry.isSymbolicLink()) {
        try {
          const real2 = fs.realpathSync(full);
          const inside = path.relative(realRoot, real2);
          if (inside.startsWith("..") || path.isAbsolute(inside) || !fs.statSync(real2).isFile()) continue;
          inspect(path.join(root, inside));
        } catch {
        }
      } else if (entry.isFile()) {
        inspect(full);
      }
    }
  };
  walk2(root);
  return found.sort((a, b) => a.path < b.path ? -1 : a.path > b.path ? 1 : 0);
}

// src/engine/markers.ts
function renderBlock(spec, was) {
  const indent = spec.indent ?? "";
  const body = spec.body.replace(/\r?\n$/, "");
  const sha = markHash(body);
  const kept = was === void 0 ? "" : ` was:${Buffer.from(was, "utf8").toString("hex")}`;
  return [commentLine(spec.comment, `@espresso-notify begin ${spec.tag} sha:${sha}${kept}`, indent), body, commentLine(spec.comment, `@espresso-notify end ${spec.tag}`, indent)].join("\n");
}
var manual = (spec, why) => ({ kind: "manual", why, snippet: renderBlock(spec), file: spec.file });
function mergeBlock(text, spec) {
  if (!TAG_PATTERN.test(spec.tag)) return manual({ ...spec, tag: "invalid" }, `"${spec.tag}" is not a tag the wizard can mark a block with.`);
  if (spec.body.trim() === "" || /@espresso-notify (?:begin|end|created)(?![\w-])/.test(spec.body)) return manual(spec, "The lines to insert are empty or contain a mark.");
  const { blocks, malformed } = findBlocks(text, spec.comment);
  if (malformed.some((problem) => problem.tag === spec.tag)) {
    return manual(spec, `The marks of "${spec.tag}" in ${spec.file} are not well formed (a begin without an end, a tag written twice or blocks inside each other).`);
  }
  const rendered = renderBlock(spec);
  const existing = blocks.find((block) => block.tag === spec.tag);
  if (existing) {
    if (!existing.intact) return manual(spec, `The block "${spec.tag}" in ${spec.file} was edited after the wizard wrote it.`);
    if (existing.sha === markHash(spec.body.replace(/\r?\n$/, ""))) return { kind: "already", why: `The block "${spec.tag}" is already in ${spec.file}.` };
    const eol = neighborEol(text, existing.start);
    const hadBreak = text.slice(existing.start, existing.end).endsWith("\n");
    const replacement = {
      start: byteOffset(text, existing.start),
      end: byteOffset(text, existing.end),
      text: withEol(rendered, eol) + (hadBreak ? eol : ""),
      why: `update the block "${spec.tag}"`
    };
    return { kind: "edit", splices: [replacement] };
  }
  if (spec.anchor === null) return manual(spec, `The place for "${spec.tag}" was not found in ${spec.file}.`);
  try {
    return { kind: "edit", splices: [insertionAt(text, spec.anchor, rendered, `add the block "${spec.tag}"`)] };
  } catch (error) {
    if (error instanceof SpliceError) return manual(spec, `The place for "${spec.tag}" in ${spec.file} is not a line of its own.`);
    throw error;
  }
}
function replaceWithBlock(text, spec, range2) {
  if (!TAG_PATTERN.test(spec.tag)) return manual({ ...spec, tag: "invalid" }, `"${spec.tag}" is not a tag the wizard can mark a block with.`);
  if (spec.body.trim() === "" || /@espresso-notify (?:begin|end|created)(?![\w-])/.test(spec.body)) return manual(spec, "The lines to insert are empty or contain a mark.");
  const { blocks, malformed } = findBlocks(text, spec.comment);
  if (malformed.some((problem) => problem.tag === spec.tag)) {
    return manual(spec, `The marks of "${spec.tag}" in ${spec.file} are not well formed (a begin without an end, a tag written twice or blocks inside each other).`);
  }
  const existing = blocks.find((block) => block.tag === spec.tag);
  if (existing) {
    if (existing.intact && existing.sha === markHash(spec.body.replace(/\r?\n$/, ""))) return { kind: "already", why: `The block "${spec.tag}" is already in ${spec.file}.` };
    return manual(spec, `The block "${spec.tag}" in ${spec.file} was edited after the wizard wrote it, or it was written for another version.`);
  }
  const was = text.slice(range2.start, range2.end);
  const eol = neighborEol(text, range2.start);
  const hadBreak = was.endsWith("\n");
  const splice = {
    start: byteOffset(text, range2.start),
    end: byteOffset(text, range2.end),
    text: withEol(renderBlock(spec, was), eol) + (hadBreak ? eol : ""),
    why: `replace the lines with the block "${spec.tag}"`
  };
  return { kind: "edit", splices: [splice] };
}
function removeBlocks(text, blocks) {
  const splices = [];
  const edited = [];
  for (const block of blocks) {
    if (!block.intact) {
      edited.push(block);
      continue;
    }
    if (block.was !== void 0) {
      splices.push({ start: byteOffset(text, block.start), end: byteOffset(text, block.end), text: block.was, why: `put back what the block "${block.tag}" replaced` });
      continue;
    }
    let start2 = block.start;
    if (block.end === text.length && !text.slice(block.start, block.end).endsWith("\n") && start2 > 0 && text[start2 - 1] === "\n") {
      start2 -= text[start2 - 2] === "\r" ? 2 : 1;
    }
    splices.push({ start: byteOffset(text, start2), end: byteOffset(text, block.end), text: "", why: `remove the block "${block.tag}"` });
  }
  return { splices, edited };
}

// src/js/root-component.ts
var MAX_SOURCE_BYTES = 1024 * 1024;
var HOOK_SOURCE = "@espresso-notify/react-native/hooks";
var KEY_NAME = "ESPRESSO_PUBLIC_KEY";
var EXTENSIONS = [".tsx", ".jsx", ".ts", ".js"];
function importPathTo(io, from, configFile) {
  const relative3 = io.path.relative(io.path.dirname(from), configFile.replace(/\.(?:[cm]?[jt]sx?)$/, "")).split(io.path.sep).join("/");
  return relative3.startsWith(".") ? relative3 : `./${relative3}`;
}
var unsafe = (why) => ({ why });
var isUnsafe = (value) => typeof value === "object" && value !== null && "why" in value && Object.keys(value).length === 1;
function relOf(io, root, file) {
  return io.path.relative(root, file).split(io.path.sep).join("/");
}
function load(io, root, file) {
  const rel5 = relOf(io, root, file);
  let bytes;
  try {
    bytes = io.fs.readFileSync(file);
  } catch {
    return unsafe(`${rel5} could not be read`);
  }
  if (bytes.length > MAX_SOURCE_BYTES) return unsafe(`${rel5} is larger than 1 MiB`);
  const text = bytes.toString("utf8");
  if (!Buffer.from(text, "utf8").equals(bytes)) return unsafe(`${rel5} is not saved as UTF-8 text`);
  if (/^(?:﻿)?(?:\s*\/\/[^\n]*\n){0,4}/.exec(text)?.[0].match(/@generated|auto-?generated|do not edit|do not modify/i)) return unsafe(`${rel5} is a generated file`);
  try {
    const ast = (0, import_parser.parse)(text, { sourceType: "unambiguous", plugins: /\.ts$/i.test(file) ? ["typescript"] : ["typescript", "jsx"], errorRecovery: false });
    return { file, rel: rel5, text, ast };
  } catch {
    return unsafe(`${rel5} has a syntax error the wizard cannot read past`);
  }
}
function filesNamed(io, dir, base) {
  const entries = listDir(io, dir);
  const found = [];
  for (const ext of EXTENSIONS) {
    const hit = findFile(entries, [`${base}${ext}`.toLowerCase()]);
    if (hit && !found.includes(hit)) found.push(hit);
  }
  return found.map((name) => io.path.join(dir, name));
}
function folderNamed(io, dir, name) {
  const hit = listDir(io, dir).find((entry) => entry.directory && entry.name.toLowerCase() === name);
  return hit ? io.path.join(dir, hit.name) : null;
}
function resolveRelative(io, from, source) {
  if (!source.startsWith(".")) return null;
  const target = io.path.resolve(io.path.dirname(from), source);
  const dir = io.path.dirname(target);
  const base = io.path.basename(target);
  const direct = listDir(io, dir).find((entry) => !entry.directory && entry.name.toLowerCase() === base.toLowerCase());
  if (direct && /\.(tsx?|jsx?)$/i.test(direct.name)) return io.path.join(dir, direct.name);
  const withExt = filesNamed(io, dir, base);
  if (withExt.length > 0) return withExt[0];
  const folder = folderNamed(io, dir, base.toLowerCase());
  if (folder) {
    const index = filesNamed(io, folder, "index");
    if (index.length > 0) return index[0];
  }
  return null;
}
function scopeOf(program) {
  const declared = /* @__PURE__ */ new Map();
  const imports = /* @__PURE__ */ new Map();
  const variables = (declaration) => {
    for (const d of declaration.declarations) if (d.id.type === "Identifier" && d.init) declared.set(d.id.name, d.init);
  };
  for (const node of program.body) {
    if (node.type === "ImportDeclaration") {
      for (const spec of node.specifiers) {
        const imported = spec.type === "ImportDefaultSpecifier" ? "default" : spec.type === "ImportNamespaceSpecifier" ? "*" : spec.imported.type === "Identifier" ? spec.imported.name : spec.imported.value;
        imports.set(spec.local.name, { source: node.source.value, imported });
      }
    } else if (node.type === "FunctionDeclaration" || node.type === "ClassDeclaration") {
      if (node.id) declared.set(node.id.name, node);
    } else if (node.type === "VariableDeclaration") {
      variables(node);
    } else if (node.type === "ExportNamedDeclaration" && node.declaration) {
      const d = node.declaration;
      if (d.type === "FunctionDeclaration" || d.type === "ClassDeclaration") {
        if (d.id) declared.set(d.id.name, d);
      } else if (d.type === "VariableDeclaration") variables(d);
    }
  }
  return { declared, imports };
}
function resolveExpression(node, scope) {
  let current = node;
  for (let step = 0; step < 12 && current; step += 1) {
    switch (current.type) {
      case "FunctionDeclaration":
      case "FunctionExpression":
      case "ArrowFunctionExpression":
        return { fn: current };
      case "ClassDeclaration":
      case "ClassExpression":
        return unsafe("the root component is a class");
      case "TSAsExpression":
      case "TSSatisfiesExpression":
      case "TSNonNullExpression":
      case "TypeCastExpression":
      case "ParenthesizedExpression":
        current = current.expression;
        break;
      case "CallExpression":
        current = current.arguments[0];
        break;
      case "Identifier": {
        const imported = scope.imports.get(current.name);
        if (imported) return { binding: imported };
        current = scope.declared.get(current.name);
        break;
      }
      default:
        return unsafe("the root component is not a function the wizard can find");
    }
  }
  return unsafe("the root component is not a function the wizard can find");
}
function exportedExpression(program, name) {
  for (const node of program.body) {
    if (name === "default" && node.type === "ExportDefaultDeclaration") return node.declaration;
    if (node.type === "ExportNamedDeclaration") {
      if (node.declaration && name !== "default") {
        const d = node.declaration;
        if ((d.type === "FunctionDeclaration" || d.type === "ClassDeclaration") && d.id?.name === name) return d;
        if (d.type === "VariableDeclaration") {
          for (const v of d.declarations) if (v.id.type === "Identifier" && v.id.name === name) return v.init;
        }
      }
      if (!node.source) {
        for (const spec of node.specifiers) {
          if (spec.type !== "ExportSpecifier") continue;
          const exported = spec.exported.type === "Identifier" ? spec.exported.name : spec.exported.value;
          if (exported === name) return spec.local;
        }
      } else if (node.specifiers.some((s) => s.type === "ExportSpecifier" && (s.exported.type === "Identifier" ? s.exported.name : s.exported.value) === name)) {
        return unsafe("the root component is re-exported from another file");
      }
    }
  }
  return null;
}
function locate(io, root, source, node, depth = 0) {
  if (isUnsafe(node)) return node;
  const resolved = resolveExpression(node, scopeOf(source.ast.program));
  if (isUnsafe(resolved)) return resolved;
  if ("fn" in resolved) return { source, fn: resolved.fn };
  if (depth >= 3) return unsafe("the root component is too many imports away");
  const file = resolveRelative(io, source.file, resolved.binding.source);
  if (!file) return unsafe(`the root component comes from "${resolved.binding.source}", which the wizard cannot follow`);
  const next = load(io, root, file);
  if (isUnsafe(next)) return next;
  const exported = exportedExpression(next.ast.program, resolved.binding.imported === "*" ? "default" : resolved.binding.imported);
  if (exported === null || exported === void 0) return unsafe(`${next.rel} does not export the root component`);
  if (isUnsafe(exported)) return exported;
  return locate(io, root, next, exported, depth + 1);
}
function calls(program, matches) {
  const found = [];
  const visit = (node) => {
    if (!node || typeof node !== "object") return;
    if (Array.isArray(node)) {
      node.forEach(visit);
      return;
    }
    const n = node;
    if (typeof n.type !== "string") return;
    if (n.type === "CallExpression" && matches(n.callee)) found.push(n);
    for (const key of Object.keys(n)) if (key !== "loc" && key !== "leadingComments" && key !== "trailingComments" && key !== "innerComments") visit(n[key]);
  };
  visit(program.body);
  return found;
}
var calleeName = (callee) => callee.type === "Identifier" ? callee.name : callee.type === "MemberExpression" && !callee.computed && callee.property.type === "Identifier" ? callee.property.name : null;
function entryFile(io, root) {
  const main2 = readPackage(io, root)?.main;
  if (typeof main2 === "string" && main2 !== "" && !main2.startsWith("expo")) {
    const file = io.path.resolve(root, main2);
    const dir = io.path.dirname(file);
    const hit = listDir(io, dir).find((entry) => !entry.directory && entry.name.toLowerCase() === io.path.basename(file).toLowerCase());
    if (hit) return io.path.join(dir, hit.name);
  }
  return filesNamed(io, root, "index")[0] ?? null;
}
function lookupRoot(io, root, kind) {
  const notes = [];
  const app = (...parts) => {
    let dir = root;
    for (const part of parts) {
      dir = dir ? folderNamed(io, dir, part) : null;
    }
    return dir;
  };
  if (kind === "expo") {
    for (const dir of [app("app"), app("src", "app")]) {
      if (!dir) continue;
      const layouts = filesNamed(io, dir, "_layout");
      if (layouts.length === 0) continue;
      if (layouts.length > 1) {
        return { located: unsafe(`there are ${layouts.length} candidates for the root layout (${layouts.map((f) => io.path.basename(f)).join(", ")})`), notes, rel: relOf(io, root, layouts[0]) };
      }
      const source = load(io, root, layouts[0]);
      if (isUnsafe(source)) return { located: source, notes, rel: relOf(io, root, layouts[0]) };
      const ignored = [...filesNamed(io, root, "App"), ...app("src") ? filesNamed(io, app("src"), "App") : []];
      if (ignored.length > 0) notes.push(`Expo Router uses ${source.rel}; the wizard ignored ${relOf(io, root, ignored[0])}.`);
      return { located: locate(io, root, source, exportedExpression(source.ast.program, "default")), notes, rel: source.rel };
    }
  }
  const entry = entryFile(io, root);
  if (entry) {
    const source = load(io, root, entry);
    if (!isUnsafe(source)) {
      const registrations = kind === "expo" ? calls(source.ast.program, (c) => calleeName(c) === "registerRootComponent") : calls(source.ast.program, (c) => c.type === "MemberExpression" && calleeName(c) === "registerComponent");
      if (registrations.length > 1) return { located: unsafe(`${source.rel} registers more than one component`), notes, rel: source.rel };
      if (registrations.length === 1) {
        const call = registrations[0];
        let target = kind === "expo" ? call.arguments[0] : call.arguments[1];
        if (kind === "bare") {
          if (target && (target.type === "ArrowFunctionExpression" || target.type === "FunctionExpression")) {
            if (target.body.type !== "BlockStatement") target = target.body;
            else {
              const returns = target.body.body.filter((s) => s.type === "ReturnStatement");
              target = returns.length === 1 ? returns[0].argument : null;
            }
          } else target = null;
        }
        return { located: locate(io, root, source, target), notes, rel: source.rel };
      }
    }
  }
  if (kind === "expo") {
    for (const dir of [root, app("src")]) {
      if (!dir) continue;
      const apps = filesNamed(io, dir, "App");
      if (apps.length === 0) continue;
      if (apps.length > 1) return { located: unsafe(`there are ${apps.length} candidates for the root component (${apps.map((f) => io.path.basename(f)).join(", ")})`), notes, rel: relOf(io, root, apps[0]) };
      const source = load(io, root, apps[0]);
      if (isUnsafe(source)) return { located: source, notes, rel: relOf(io, root, apps[0]) };
      return { located: locate(io, root, source, exportedExpression(source.ast.program, "default")), notes, rel: source.rel };
    }
  }
  return { located: unsafe("no root component was found"), notes, rel: kind === "expo" ? "App.tsx" : "index.js" };
}
function nextLine(text, at) {
  const newline = text.indexOf("\n", at);
  return newline < 0 ? null : newline + 1;
}
function restIsBlank(text, at) {
  const end = text.indexOf("\n", at);
  const rest = text.slice(at, end < 0 ? text.length : end).trim();
  return rest === "" || rest.startsWith("//") || rest.startsWith("/*") && rest.endsWith("*/");
}
var lineIndent = (text, at) => /^[ \t]*/.exec(text.slice(text.lastIndexOf("\n", at - 1) + 1))?.[0] ?? "";
function styleOf(text, program) {
  const imports = program.body.filter((n) => n.type === "ImportDeclaration");
  const last = imports[imports.length - 1];
  if (!last) return { quote: "'", semi: ";" };
  return { quote: text[last.source.start ?? 0] === '"' ? '"' : "'", semi: text[(last.end ?? 1) - 1] === ";" ? ";" : "" };
}
function importAnchor(text, program) {
  const imports = program.body.filter((n) => n.type === "ImportDeclaration");
  const last = imports[imports.length - 1];
  if (last) {
    const end = last.end ?? 0;
    if (!restIsBlank(text, end)) return unsafe("the last import shares its line with other code");
    return nextLine(text, end) ?? text.length;
  }
  const directive = program.directives[program.directives.length - 1];
  if (directive) return nextLine(text, directive.end ?? 0) ?? text.length;
  if (program.interpreter) return nextLine(text, program.interpreter.end ?? 0) ?? text.length;
  return 0;
}
function hookAnchor(text, fn) {
  if (fn.body.type !== "BlockStatement") return unsafe("the root component has a body that is an expression");
  const body = fn.body;
  const open = body.start ?? 0;
  if (!restIsBlank(text, open + 1)) return unsafe("the body of the root component starts on the same line as its opening brace");
  let after = open + 1;
  const lastDirective = body.directives[body.directives.length - 1];
  if (lastDirective) after = lastDirective.end ?? after;
  if (!restIsBlank(text, after)) return unsafe("the first statement of the root component shares its line");
  const anchor = nextLine(text, after);
  if (anchor === null) return unsafe("the root component ends on its first line");
  const first = lastDirective ?? body.body[0];
  const braceIndent = lineIndent(text, open);
  const indent = first ? lineIndent(text, first.start ?? 0) : `${braceIndent}${braceIndent.includes("	") ? "	" : "  "}`;
  return { anchor, indent };
}
function hookCalls(program) {
  return calls(program, (callee) => calleeName(callee) === "usePushNotifications");
}
function sameKey(call) {
  const config = call.arguments[0];
  if (!config || config.type !== "ObjectExpression") return false;
  const prop = config.properties.find((p) => p.type === "ObjectProperty" && (p.key.type === "Identifier" && p.key.name === "projectId" || p.key.type === "StringLiteral" && p.key.value === "projectId"));
  return !!prop && prop.value.type === "Identifier" && prop.value.name === KEY_NAME;
}
function combine(results, rel5) {
  const manual13 = results.find((r) => r.kind === "manual");
  if (manual13) return manual13;
  const splices = [];
  for (const r of results) if (r.kind === "edit") splices.push(...r.splices);
  if (splices.length > 0) return { kind: "edit", splices };
  return { kind: "already", why: `The imports and the call of the hook are already in ${rel5}.` };
}
function snippetFor(style, importPath) {
  return [
    `import { usePushNotifications } from ${style.quote}${HOOK_SOURCE}${style.quote}${style.semi}`,
    `import { ${KEY_NAME} } from ${style.quote}${importPath}${style.quote}${style.semi}`,
    "",
    `// first line of your root component:`,
    `usePushNotifications({ projectId: ${KEY_NAME} })${style.semi}`
  ].join("\n");
}
function planHookInText(source, fn, why, importPath) {
  const { text, ast, rel: rel5, file } = source;
  const style = styleOf(text, ast.program);
  const checks = [];
  const marks = findBlocks(text, "//");
  const hasMark = (tag) => marks.blocks.some((b) => b.tag === tag) || marks.malformed.some((p) => p.tag === tag);
  if (!hasMark("root-hook")) {
    const written = hookCalls(ast.program).filter((c) => !marks.blocks.some((b) => (c.start ?? 0) >= b.start && (c.end ?? 0) <= b.end));
    if (written.length > 0) {
      if (!written.every(sameKey)) checks.push(`Check ${rel5}: it already calls usePushNotifications, with a key other than the one of this project. The wizard did not change it.`);
      return { result: { kind: "already", why: `usePushNotifications is already called in ${rel5}.` }, checks };
    }
    const imported = [...scopeOf(ast.program).imports.keys()].includes("usePushNotifications");
    if (imported && !hasMark("root-import")) {
      return { result: { kind: "manual", why: `${rel5} already imports usePushNotifications but does not call it. Call it as the first line of the root component.`, snippet: snippetFor(style, importPath), file }, checks };
    }
  }
  const importBody = [
    `import { usePushNotifications } from ${style.quote}${HOOK_SOURCE}${style.quote}${style.semi}`,
    `import { ${KEY_NAME} } from ${style.quote}${importPath}${style.quote}${style.semi}`
  ].join("\n");
  const needImport = !hasMark("root-import");
  const needHook = !hasMark("root-hook");
  const failure = (reason) => ({
    result: { kind: "manual", why: `The root component was not changed: ${reason}. Add the two imports after your last import and the call as the first line of the root component of ${rel5}.`, snippet: snippetFor(style, importPath), file },
    checks
  });
  let importPoint = null;
  let hookPoint = null;
  if (needImport) importPoint = importAnchor(text, ast.program);
  if (needHook) hookPoint = why ? unsafe(why) : fn ? hookAnchor(text, fn) : unsafe("no root component was found");
  if (importPoint !== null && isUnsafe(importPoint)) return failure(importPoint.why);
  if (hookPoint !== null && isUnsafe(hookPoint)) return failure(hookPoint.why);
  const importSpec = { file: rel5, tag: "root-import", comment: "//", anchor: typeof importPoint === "number" ? importPoint : null, body: importBody };
  const hookIndent = hookPoint && !isUnsafe(hookPoint) ? hookPoint.indent : "";
  const hookSpec = {
    file: rel5,
    tag: "root-hook",
    comment: "//",
    anchor: hookPoint && !isUnsafe(hookPoint) ? hookPoint.anchor : null,
    body: `${hookIndent}usePushNotifications({ projectId: ${KEY_NAME} })${style.semi}`,
    indent: hookIndent
  };
  const results = [mergeBlock(text, importSpec), mergeBlock(text, hookSpec)];
  return { result: combine(results, rel5), checks };
}
function planRootComponent(io, root, kind, input) {
  const found = lookupRoot(io, root, kind);
  const missing = (why, rel5) => ({
    file: null,
    rel: rel5,
    result: {
      kind: "manual",
      why: `The root component was not changed: ${why}. Add the two imports after your last import and the call as the first line of your root component.`,
      snippet: snippetFor({ quote: "'", semi: ";" }, importPathTo(io, io.path.join(root, "App"), input.configFile)),
      file: rel5
    },
    checks: [],
    notes: found.notes
  });
  if (isUnsafe(found.located)) return missing(found.located.why, found.rel);
  const { source, fn } = found.located;
  const { result, checks } = planHookInText(source, fn, null, importPathTo(io, source.file, input.configFile));
  return { file: source.file, rel: source.rel, result, checks, notes: found.notes };
}

// src/web/safe-path.ts
var isForeignAbsolute = (raw) => import_node_path.default.posix.isAbsolute(raw) || import_node_path.default.win32.isAbsolute(raw) || /^[A-Za-z]:/.test(raw);
function resolveInside(io, root, base, raw) {
  if (raw === "" || raw.includes("\0")) return unsafe("the path is empty or has a null byte");
  if (isForeignAbsolute(raw) || io.path.isAbsolute(raw)) return unsafe(`${raw} is an absolute path, not a file of the app`);
  const absolute = io.path.resolve(base, raw);
  if (!isInside(io, root, absolute)) return unsafe(`${raw} leaves the app folder`);
  const within = resolveWithin(io, root, absolute);
  if (within.ok) return absolute;
  if (within.reason === "symlink") return unsafe(`${raw} is, or is inside, a symbolic link`);
  if (within.reason === "outside") return unsafe(`${raw} leaves the app folder`);
  return unsafe("the app folder cannot be read");
}
function readBounded(io, file, max = MAX_SOURCE_BYTES) {
  const name = io.path.basename(file);
  let bytes;
  try {
    if (io.fs.statSync(file).size > max) return unsafe(`${name} is larger than 1 MiB`);
    bytes = io.fs.readFileSync(file);
  } catch {
    return unsafe(`${name} could not be read`);
  }
  if (bytes.length > max) return unsafe(`${name} is larger than 1 MiB`);
  if (bytes.includes(0)) return unsafe(`${name} is not a text file`);
  const text = bytes.toString("utf8");
  if (!Buffer.from(text, "utf8").equals(bytes)) return unsafe(`${name} is not saved as UTF-8 text`);
  return text;
}
function readInside(io, root, rel5) {
  const file = resolveInside(io, root, root, rel5);
  return typeof file === "string" ? readBounded(io, file) : file;
}
function loadInside(io, root, file) {
  const rel5 = io.path.relative(root, file).split(io.path.sep).join("/");
  const inside = resolveInside(io, root, root, rel5 === "" ? file : rel5);
  if (typeof inside !== "string") return inside;
  const text = readBounded(io, inside);
  if (typeof text !== "string") return text;
  return load(io, root, inside);
}

// src/web/angular-entry.ts
var EMPTY = { entry: null, projects: [], ssr: false, publicDir: null, assetsFolder: null, base: null, port: null };
var clean = (path) => path.replace(/\\/g, "/").replace(/^\.\//, "").replace(/\/+$/, "");
var isInside2 = (path) => path !== "" && !path.startsWith("/") && !/^[A-Za-z]:/.test(path) && !clean(path).split("/").includes("..");
var isServerFile = (path) => /(^|\/)(main\.server|server)\.[cm]?[jt]s$/.test(path);
function rootedAt(project) {
  const targets = project.architect ?? project.targets ?? {};
  const options = targets.build?.options ?? {};
  return {
    assets: Array.isArray(options.assets) ? options.assets : [],
    options,
    serve: targets.serve?.options ?? {},
    hasServerTarget: targets.server !== void 0 || targets["serve-ssr"] !== void 0
  };
}
function angularWorkspace(io, root) {
  const text = readInside(io, root, "angular.json");
  if (typeof text !== "string") return { ...EMPTY, projects: [] };
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    return { ...EMPTY, projects: [] };
  }
  const all = json?.projects;
  if (all === null || typeof all !== "object") return { ...EMPTY, projects: [] };
  const apps = Object.entries(all).filter(([, project]) => project !== null && typeof project === "object" && (project.projectType === void 0 || project.projectType === "application"));
  const result = { ...EMPTY, projects: apps.map(([name]) => name) };
  const first = apps[0]?.[1];
  if (!first) return result;
  const { assets, options, serve, hasServerTarget } = rootedAt(first);
  result.ssr = options.ssr === true || options.ssr !== null && typeof options.ssr === "object" || typeof options.server === "string" || hasServerTarget;
  for (const asset of assets) {
    if (asset && typeof asset === "object") {
      const { input, output } = asset;
      if (typeof input === "string" && (output === void 0 || output === "" || output === "/")) {
        result.publicDir = clean(input);
        break;
      }
    } else if (typeof asset === "string" && !/\.[A-Za-z0-9]+$/.test(asset)) {
      result.assetsFolder = result.assetsFolder ?? clean(asset);
    }
  }
  if (result.publicDir !== null) result.assetsFolder = null;
  if (typeof options.baseHref === "string" && options.baseHref !== "" && options.baseHref !== "/") result.base = options.baseHref;
  if (typeof serve.port === "number") result.port = serve.port;
  if (apps.length === 1) {
    const named = typeof options.browser === "string" ? options.browser : typeof options.main === "string" ? options.main : null;
    let candidate = null;
    if (named !== null) candidate = isInside2(named) && !isServerFile(named) ? clean(named) : null;
    else {
      const base = typeof first.sourceRoot === "string" && isInside2(first.sourceRoot) ? clean(first.sourceRoot) : typeof first.root === "string" && isInside2(first.root) ? `${clean(first.root)}/src` : "src";
      candidate = `${base}/main.ts`;
    }
    if (candidate !== null && isFile(io, io.path.join(root, ...candidate.split("/")))) result.entry = candidate;
  }
  return result;
}

// src/web/detect.ts
function exhaustive(value) {
  throw new Error(`unhandled case: ${String(value)}`);
}
var FRAMEWORK_LABELS = {
  next: "Next.js",
  nuxt: "Nuxt",
  sveltekit: "SvelteKit",
  angular: "Angular",
  remix: "Remix",
  "react-router": "React Router",
  astro: "Astro",
  cra: "Create React App",
  "vue-cli": "Vue CLI",
  solidstart: "SolidStart",
  vite: "Vite",
  other: "web app",
  plain: "a page without a bundler"
};
var NEXT_FLOOR = 13;
var ANGULAR_FLOOR = 17;
var REMIX_FLOOR = 2;
var REACT_ROUTER_FLOOR = 7;
var ASTRO_FLOOR = 4;
var SOLIDSTART_FLOOR = 1;
var detectedMessage = (web) => web.framework === "plain" ? "Detected a web page without a bundler." : `Detected a web app (${web.label}).`;
var NAMES = (deps, ...names) => names.some((name) => deps[name] !== void 0);
var PREFIX = (deps, prefix) => Object.keys(deps).some((name) => name.startsWith(prefix));
var OTHER_FRAMEWORKS = ["gatsby", "@docusaurus/core", "@11ty/eleventy", "@builder.io/qwik", "@builder.io/qwik-city"];
var OTHER_LABELS = [["gatsby", "Gatsby"], ["@docusaurus/core", "Docusaurus"], ["@11ty/eleventy", "Eleventy"], ["@builder.io/qwik-city", "Qwik City"], ["@builder.io/qwik", "Qwik"]];
var OTHER_BUNDLERS = ["webpack", "parcel", "esbuild", "rollup", "@rspack/core", "@rsbuild/core", "snowpack"];
function frameworkOf(deps) {
  if (NAMES(deps, "next")) return "next";
  if (NAMES(deps, "nuxt", "nuxt3")) return "nuxt";
  if (NAMES(deps, "@sveltejs/kit")) return "sveltekit";
  if (NAMES(deps, "@angular/core")) return "angular";
  if (PREFIX(deps, "@remix-run/")) return "remix";
  if (PREFIX(deps, "@react-router/")) return "react-router";
  if (NAMES(deps, "astro")) return "astro";
  if (NAMES(deps, "react-scripts")) return "cra";
  if (NAMES(deps, "@vue/cli-service")) return "vue-cli";
  if (NAMES(deps, "@solidjs/start")) return "solidstart";
  if (NAMES(deps, ...OTHER_FRAMEWORKS)) return "other";
  if (NAMES(deps, "vite")) return "vite";
  return null;
}
var UI_PACKAGES = [["react", "react"], ["preact", "preact"], ["vue", "vue"], ["svelte", "svelte"], ["solid", "solid-js"]];
var UI_LABELS = { react: "React", preact: "Preact", vue: "Vue", svelte: "Svelte", solid: "Solid" };
function uiOf(deps) {
  const found = UI_PACKAGES.filter(([, name]) => deps[name] !== void 0).map(([ui]) => ui);
  return found.length === 1 ? found[0] : null;
}
var viteLabel = (ui) => ui === null || ui === "react" ? FRAMEWORK_LABELS.vite : `${FRAMEWORK_LABELS.vite} + ${UI_LABELS[ui]}`;
var ABSENT = { kind: "absent" };
var DYNAMIC = { kind: "dynamic" };
var keyName = (key) => key.type === "Identifier" ? key.name : key.type === "StringLiteral" ? key.value : null;
function topLevelValue(program, name) {
  for (const node of program.body) {
    const declaration = node.type === "ExportNamedDeclaration" && node.declaration ? node.declaration : node;
    if (declaration.type !== "VariableDeclaration") continue;
    for (const declarator of declaration.declarations) if (declarator.id.type === "Identifier" && declarator.id.name === name) return declarator.init ?? null;
  }
  return null;
}
function objectOf(node, program, depth = 0) {
  if (!node || depth > 6) return null;
  switch (node.type) {
    case "ObjectExpression":
      return node;
    case "TSAsExpression":
    case "TSSatisfiesExpression":
    case "ParenthesizedExpression":
    case "TSNonNullExpression":
      return objectOf(node.expression, program, depth + 1);
    case "Identifier":
      return objectOf(topLevelValue(program, node.name), program, depth + 1);
    case "ArrowFunctionExpression":
    case "FunctionExpression":
    case "FunctionDeclaration": {
      if (node.body.type !== "BlockStatement") return objectOf(node.body, program, depth + 1);
      const returns = node.body.body.filter((s) => s.type === "ReturnStatement");
      return objectOf(returns[returns.length - 1]?.argument, program, depth + 1);
    }
    case "CallExpression": {
      for (const argument of node.arguments) {
        const found = objectOf(argument, program, depth + 1);
        if (found) return found;
      }
      return objectOf(node.callee, program, depth + 1);
    }
    default:
      return null;
  }
}
function configObject(program) {
  for (const node of program.body) {
    if (node.type === "ExportDefaultDeclaration") {
      const found = objectOf(node.declaration, program);
      if (found) return found;
    }
    if (node.type === "ExpressionStatement" && node.expression.type === "AssignmentExpression") {
      const left = node.expression.left;
      if (left.type === "MemberExpression" && left.object.type === "Identifier" && left.object.name === "module" && left.property.type === "Identifier" && left.property.name === "exports") {
        const found = objectOf(node.expression.right, program);
        if (found) return found;
      }
    }
  }
  return null;
}
function literalOf(node) {
  switch (node.type) {
    case "StringLiteral":
    case "NumericLiteral":
    case "BooleanLiteral":
      return { kind: "value", value: node.value };
    case "TemplateLiteral":
      return node.expressions.length === 0 ? { kind: "value", value: node.quasis.map((q) => q.value.cooked ?? "").join("") } : DYNAMIC;
    case "TSAsExpression":
    case "TSSatisfiesExpression":
    case "ParenthesizedExpression":
      return literalOf(node.expression);
    default:
      return DYNAMIC;
  }
}
function lookupInText(text, path) {
  const key = path[path.length - 1];
  const found = new RegExp(`(?:^|[\\s,{])['"]?${key}['"]?\\s*:\\s*(?:(['"\`])([^'"\`\\n$]*)\\1|(true|false|\\d+))`, "m").exec(text);
  if (found) return { kind: "value", value: found[2] !== void 0 ? found[2] : found[3] === "true" ? true : found[3] === "false" ? false : Number(found[3]) };
  return new RegExp(`(?:^|[\\s,{])['"]?${key}['"]?\\s*[:,}]`, "m").test(text) ? DYNAMIC : ABSENT;
}
function setting(io, folder, names, path) {
  const name = findFile(listDir(io, folder), names);
  if (!name) return ABSENT;
  const file = io.path.join(folder, name);
  const source = loadInside(io, folder, file);
  if (!isUnsafe(source)) {
    const object = configObject(source.ast.program);
    if (object) return lookupObject(object, path, source.ast.program);
  }
  const text = readInside(io, folder, name);
  return typeof text === "string" ? lookupInText(text, path) : ABSENT;
}
function lookupObject(object, path, program) {
  let current = object;
  for (let i = 0; i < path.length; i += 1) {
    const prop = current.properties.find((p) => p.type === "ObjectProperty" && keyName(p.key) === path[i]);
    if (!prop) return ABSENT;
    if (i === path.length - 1) return literalOf(prop.value);
    const next = objectOf(prop.value, program);
    if (!next) return DYNAMIC;
    current = next;
  }
  return ABSENT;
}
var CONFIG_NAMES = (base) => ["ts", "js", "mjs", "mts", "cjs", "cts"].map((ext) => `${base}.config.${ext}`);
var firstOf = (io, dir, bases) => {
  const entries = listDir(io, dir);
  for (const base of bases) {
    const hit = findFile(entries, ["tsx", "ts", "jsx", "js", "mjs"].map((ext) => `${base}.${ext}`));
    if (hit) return io.path.join(dir, hit);
  }
  return null;
};
var rel = (io, root, file) => io.path.relative(root, file).split(io.path.sep).join("/");
function folderIn(io, root, ...parts) {
  let dir = root;
  for (const part of parts) {
    const hit = findFolder(listDir(io, dir), part);
    if (!hit) return null;
    dir = io.path.join(dir, hit);
  }
  return dir;
}
function majorOf(io, root, name, deps) {
  return installedVersion(io, root, name)?.major ?? majorFromRange(deps[name]);
}
var DEV_PORTS = {
  next: 3e3,
  nuxt: 3e3,
  sveltekit: 5173,
  angular: 4200,
  remix: 5173,
  "react-router": 5173,
  astro: 4321,
  cra: 3e3,
  "vue-cli": 8080,
  solidstart: 3e3,
  vite: 5173,
  other: 3e3,
  plain: 8080
};
function portFromScripts(pkg) {
  const scripts = pkg?.scripts ?? {};
  for (const name of ["dev", "start", "serve"]) {
    const script = scripts[name];
    if (typeof script !== "string") continue;
    const found = /(?:--port(?:=|\s+)|\s-p(?:=|\s*))(\d{2,5})\b/.exec(script);
    if (found) {
      const port = Number(found[1]);
      if (port > 0 && port < 65536) return port;
    }
  }
  return null;
}
var portOf = (literal) => literal.kind === "value" && typeof literal.value === "number" && literal.value > 0 && literal.value < 65536 ? literal.value : null;
var baseOf = (literal) => literal.kind === "value" && typeof literal.value === "string" && literal.value !== "" && literal.value !== "/" ? literal.value : null;
function moduleScripts(io, root) {
  const html = readInside(io, root, "index.html");
  if (typeof html !== "string") return [];
  const body = html.search(/<body\b/i);
  const found = [];
  for (const match of html.matchAll(/<script\b[^>]*>/gi)) {
    const tag = match[0];
    if (!/\btype\s*=\s*["']module["']/i.test(tag)) continue;
    const src = /\bsrc\s*=\s*["']([^"'?#]+)["']/i.exec(tag)?.[1];
    if (!src || /^[a-z]+:/i.test(src) || src.startsWith("//")) continue;
    const file = resolveInside(io, root, root, src.replace(/^\.?\/+/, ""));
    if (typeof file !== "string" || !isFile(io, file)) continue;
    const rel5 = io.path.relative(root, file).split(io.path.sep).join("/");
    if (!found.some((entry) => entry.rel === rel5)) found.push({ rel: rel5, inBody: body >= 0 && (match.index ?? 0) > body });
  }
  return found;
}
function viteEntry(io, root) {
  const scripts = moduleScripts(io, root);
  if (scripts.length === 1) return { entry: scripts[0].rel };
  if (scripts.length > 1) {
    const inBody = scripts.filter((script) => script.inBody);
    if (inBody.length === 1) return { entry: inBody[0].rel };
    return { entry: null, why: `index.html loads more than one module script (${scripts.map((script) => script.rel).join(", ")})` };
  }
  const src = folderIn(io, root, "src");
  const guess = src ? firstOf(io, src, ["main", "index"]) : null;
  return { entry: guess ? rel(io, root, guess) : null };
}
function viteRootIsApp(io, root, value) {
  if (value === "" || value.includes("\0")) return false;
  const target = io.path.resolve(root, value);
  return target === io.path.resolve(root);
}
function vuePages(io, root) {
  const name = findFile(listDir(io, root), CONFIG_NAMES("vue"));
  if (!name) return { kind: "none" };
  const source = loadInside(io, root, io.path.join(root, name));
  if (isUnsafe(source)) return { kind: "none" };
  const config = configObject(source.ast.program);
  const pages = config?.properties.find((p) => p.type === "ObjectProperty" && keyName(p.key) === "pages");
  if (!pages) return { kind: "none" };
  const object = objectOf(pages.value, source.ast.program);
  if (!object) return { kind: "dynamic" };
  const entries = [];
  for (const property of object.properties) {
    if (property.type !== "ObjectProperty") return { kind: "dynamic" };
    const value = property.value;
    const direct = literalOf(value);
    if (direct.kind === "value" && typeof direct.value === "string") {
      entries.push(direct.value);
      continue;
    }
    const inner = value.type === "ObjectExpression" ? lookupObject(value, ["entry"], source.ast.program) : DYNAMIC;
    if (inner.kind === "value" && typeof inner.value === "string") entries.push(inner.value);
    else return { kind: "dynamic" };
  }
  return entries.length === 0 ? { kind: "none" } : { kind: "entries", entries };
}
function indexHtmlFolder(io, root) {
  for (const folder of ["", "public", "www", "static", "src"]) {
    const dir = folder === "" ? root : folderIn(io, root, folder);
    if (dir && isFile(io, io.path.join(dir, "index.html"))) return dir;
  }
  return null;
}
function angularBaseFromHtml(io, root) {
  const html = readInside(io, root, "src/index.html");
  const href = typeof html === "string" ? /<base\b[^>]*\bhref\s*=\s*["']([^"']*)["']/i.exec(html)?.[1] : void 0;
  return href === void 0 ? null : baseOf({ kind: "value", value: href });
}
var sdkImportedIn = (io, root, rel5) => {
  if (!rel5) return false;
  const text = readInside(io, root, rel5);
  return typeof text === "string" && /['"]@espresso-notify\/web(?:\/[^'"]*)?['"]/.test(text);
};
function detectWeb(io, root, pkg, explicit = false) {
  const deps = pkg ? allDependencies(pkg) : {};
  let framework = frameworkOf(deps);
  if (framework === "other" && !explicit) framework = null;
  const hasPackageJson = pkg !== null;
  const htmlFolder = indexHtmlFolder(io, root);
  if (framework === null && explicit) {
    if (NAMES(deps, ...OTHER_BUNDLERS) && (htmlFolder !== null || hasPackageJson)) framework = "other";
    else if (htmlFolder !== null) framework = "plain";
  }
  if (framework === null) return null;
  const notes = [];
  const detection = {
    framework,
    label: FRAMEWORK_LABELS[framework],
    ui: null,
    version: null,
    hasPackageJson,
    hasBundler: framework !== "plain",
    publicDir: null,
    entry: null,
    sdkImported: false,
    devPort: DEV_PORTS[framework],
    base: null,
    buildDir: null,
    notes
  };
  const manual13 = (why, path) => {
    detection.publicDir = null;
    detection.publicManual = { why, path: `${path}/push/espressonotify/espresso-notify-sw.js` };
  };
  const publicFrom = (names, path, fallback) => {
    const value = setting(io, root, names, path);
    if (value.kind === "value" && typeof value.value === "string" && value.value !== "") {
      detection.publicDir = value.value.replace(/\\/g, "/").replace(/^\.\//, "").replace(/\/+$/, "");
    } else if (value.kind === "absent") detection.publicDir = fallback;
    else manual13(`the configuration sets \`${path.join(".")}\` and the wizard cannot read where it points`, fallback);
  };
  const scriptPort = portFromScripts(pkg);
  switch (framework) {
    case "next": {
      const version = majorOf(io, root, "next", deps);
      detection.version = version;
      const hasApp = folderIn(io, root, "app") ?? folderIn(io, root, "src", "app");
      const hasPages = folderIn(io, root, "pages") ?? folderIn(io, root, "src", "pages");
      const appLayout = hasApp ? firstOf(io, hasApp, ["layout"]) : null;
      const pagesApp = hasPages ? firstOf(io, hasPages, ["_app"]) : null;
      if (appLayout) {
        detection.router = "app";
        detection.entry = rel(io, root, appLayout);
        if (pagesApp) notes.push(`Next.js uses the App Router (${detection.entry}); the wizard ignored the Pages Router (${rel(io, root, pagesApp)}).`);
      } else if (pagesApp) {
        detection.router = "pages";
        detection.entry = rel(io, root, pagesApp);
      }
      if (version !== null && version < NEXT_FLOOR && !pagesApp) {
        detection.floorProblem = `Next.js ${version} is too old. The wizard needs Next.js ${NEXT_FLOOR} or newer, or an app with pages/_app.`;
      }
      detection.publicDir = "public";
      const names = CONFIG_NAMES("next");
      detection.base = baseOf(setting(io, root, names, ["basePath"]));
      const dist = setting(io, root, names, ["distDir"]);
      if (dist.kind === "value" && typeof dist.value === "string") detection.buildDir = dist.value;
      break;
    }
    case "nuxt": {
      const version = majorOf(io, root, "nuxt", deps);
      detection.version = version;
      detection.publicDir = version !== null && version < 3 ? "static" : "public";
      detection.base = baseOf(setting(io, root, CONFIG_NAMES("nuxt"), ["app", "baseURL"]));
      break;
    }
    case "sveltekit": {
      detection.version = majorOf(io, root, "@sveltejs/kit", deps);
      publicFrom(CONFIG_NAMES("svelte"), ["kit", "files", "assets"], "static");
      detection.base = baseOf(setting(io, root, CONFIG_NAMES("svelte"), ["kit", "paths", "base"]));
      const src = folderIn(io, root, "src");
      detection.entry = src ? ((entry) => entry ? rel(io, root, entry) : null)(firstOf(io, src, ["hooks.client"])) : null;
      break;
    }
    case "angular": {
      const version = majorOf(io, root, "@angular/core", deps);
      detection.version = version;
      if (version !== null && version < ANGULAR_FLOOR) detection.floorProblem = `Angular ${version} is too old. The wizard needs Angular ${ANGULAR_FLOOR} or newer.`;
      const angular = angularWorkspace(io, root);
      detection.projects = angular.projects;
      if (angular.publicDir) detection.publicDir = angular.publicDir;
      else manual13("Angular serves at the root only the folders listed in `assets` of angular.json with no output folder, and none is", "public");
      detection.base = angular.base ?? angularBaseFromHtml(io, root);
      if (angular.port) detection.devPort = angular.port;
      if (angular.entry) detection.entry = angular.entry;
      else if (angular.projects.length === 0 && isFile(io, io.path.join(root, "src", "main.ts"))) detection.entry = "src/main.ts";
      if (detection.entry === null && angular.projects.length > 1) detection.entryWhy = `angular.json has more than one application (${angular.projects.join(", ")})`;
      break;
    }
    case "cra": {
      detection.publicDir = "public";
      const src = folderIn(io, root, "src");
      const entry = src ? firstOf(io, src, ["index"]) : null;
      detection.entry = entry ? rel(io, root, entry) : null;
      break;
    }
    case "vue-cli": {
      detection.version = majorOf(io, root, "@vue/cli-service", deps);
      detection.publicDir = "public";
      const names = CONFIG_NAMES("vue");
      const publicPath = setting(io, root, names, ["publicPath"]);
      detection.base = baseOf(publicPath);
      if (publicPath.kind === "dynamic") notes.push("vue.config sets publicPath to a value the wizard cannot read, so it assumes the app is served at the root of the domain.");
      const port = portOf(setting(io, root, names, ["devServer", "port"]));
      if (port) detection.devPort = port;
      const pages = vuePages(io, root);
      if (pages.kind === "dynamic") {
        detection.entryWhy = "vue.config sets `pages` to a value the wizard cannot read";
      } else if (pages.kind === "entries" && pages.entries.length > 1) {
        detection.entryWhy = `vue.config lists more than one page (${pages.entries.join(", ")})`;
      } else if (pages.kind === "entries") {
        const file = resolveInside(io, root, root, pages.entries[0].replace(/^\.?\/+/, ""));
        if (typeof file === "string" && isFile(io, file)) detection.entry = rel(io, root, file);
        else detection.entryWhy = `the page entry ${pages.entries[0]} of vue.config is not a file inside the app`;
      } else {
        const src = folderIn(io, root, "src");
        const entry = src ? firstOf(io, src, ["main"]) : null;
        detection.entry = entry ? rel(io, root, entry) : null;
      }
      break;
    }
    case "solidstart": {
      const version = majorOf(io, root, "@solidjs/start", deps);
      detection.version = version;
      if (version !== null && version < SOLIDSTART_FLOOR) detection.floorProblem = `SolidStart ${version} is too old. The wizard needs SolidStart ${SOLIDSTART_FLOOR} or newer.`;
      const viteNames = CONFIG_NAMES("vite");
      const appNames = CONFIG_NAMES("app");
      const isVite = version !== null ? version >= 2 : findFile(listDir(io, root), viteNames) !== void 0;
      detection.devPort = isVite ? 5173 : 3e3;
      publicFrom(viteNames, ["publicDir"], "public");
      const port = portOf(setting(io, root, appNames, ["server", "port"])) ?? portOf(setting(io, root, appNames, ["vite", "server", "port"])) ?? portOf(setting(io, root, viteNames, ["server", "port"]));
      if (port) detection.devPort = port;
      detection.base = baseOf(setting(io, root, viteNames, ["base"])) ?? baseOf(setting(io, root, appNames, ["vite", "base"]));
      const src = folderIn(io, root, "src");
      const entry = src ? firstOf(io, src, ["entry-client"]) : null;
      detection.entry = entry ? rel(io, root, entry) : null;
      if (detection.entry === null) detection.entryWhy = "the app has no src/entry-client file, and the wizard does not create one";
      break;
    }
    case "vite": {
      detection.version = majorOf(io, root, "vite", deps);
      detection.ui = uiOf(deps);
      detection.label = viteLabel(detection.ui);
      const names = CONFIG_NAMES("vite");
      const publicDir = setting(io, root, names, ["publicDir"]);
      if (publicDir.kind === "value" && publicDir.value === false) manual13("the Vite configuration turns the public folder off (`publicDir: false`)", "public");
      else publicFrom(names, ["publicDir"], "public");
      detection.base = baseOf(setting(io, root, names, ["base"]));
      const port = portOf(setting(io, root, names, ["server", "port"]));
      if (port) detection.devPort = port;
      const found = viteEntry(io, root);
      detection.entry = found.entry;
      if (found.why) detection.entryWhy = found.why;
      const viteRoot = setting(io, root, names, ["root"]);
      if (viteRoot.kind !== "absent" && !(viteRoot.kind === "value" && typeof viteRoot.value === "string" && viteRootIsApp(io, root, viteRoot.value))) {
        detection.entry = null;
        detection.entryWhy = "the Vite configuration sets `root` to a folder other than the app folder, or to a value the wizard cannot read";
        manual13("the Vite configuration sets `root` to a folder other than the app folder, or to a value the wizard cannot read", "public");
      }
      break;
    }
    case "remix":
    case "react-router": {
      const version = framework === "remix" ? majorOf(io, root, "@remix-run/react", deps) ?? majorOf(io, root, "@remix-run/dev", deps) : majorOf(io, root, "@react-router/dev", deps) ?? majorOf(io, root, "react-router", deps);
      detection.version = version;
      const floor = framework === "remix" ? REMIX_FLOOR : REACT_ROUTER_FLOOR;
      if (version !== null && version < floor) detection.floorProblem = `${FRAMEWORK_LABELS[framework]} ${version} is too old. The wizard needs ${FRAMEWORK_LABELS[framework]} ${floor} or newer.`;
      detection.publicDir = "public";
      const app = folderIn(io, root, "app");
      const entry = app ? firstOf(io, app, ["entry.client"]) : null;
      detection.entry = entry ? rel(io, root, entry) : null;
      if (!NAMES(deps, "vite") && framework === "remix") detection.devPort = 3e3;
      break;
    }
    case "astro": {
      const version = majorOf(io, root, "astro", deps);
      detection.version = version;
      if (version !== null && version < ASTRO_FLOOR) detection.floorProblem = `Astro ${version} is too old. The wizard needs Astro ${ASTRO_FLOOR} or newer.`;
      publicFrom(CONFIG_NAMES("astro"), ["publicDir"], "public");
      break;
    }
    case "other": {
      const named = OTHER_LABELS.find(([name]) => deps[name] !== void 0);
      if (named) detection.label = named[1];
      if (deps.gatsby !== void 0) {
        detection.publicDir = "static";
        break;
      }
      const folder = folderIn(io, root, "public") ?? folderIn(io, root, "static") ?? folderIn(io, root, "www") ?? htmlFolder;
      if (folder) detection.publicDir = rel(io, root, folder) || ".";
      else manual13("the wizard could not tell which folder the server serves at the root", "public");
      break;
    }
    case "plain": {
      detection.publicDir = htmlFolder ? rel(io, root, htmlFolder) || "." : ".";
      break;
    }
    default:
      return exhaustive(framework);
  }
  if (scriptPort) detection.devPort = scriptPort;
  detection.sdkImported = sdkImportedIn(io, root, detection.entry);
  if (detection.publicDir === "") detection.publicDir = ".";
  return detection;
}
function isWebApp(io, dir, pkg) {
  const framework = frameworkOf(allDependencies(pkg));
  if (framework === null || framework === "other") return false;
  const entries = listDir(io, dir);
  const has = (...names) => findFile(entries, names) !== void 0;
  const folder = (...names) => names.some((name) => findFolder(entries, name) !== void 0);
  const src = findFolder(entries, "src");
  const inSrc = (name) => src ? findFolder(listDir(io, io.path.join(dir, src)), name) !== void 0 : false;
  switch (framework) {
    case "next":
      return folder("app", "pages") || inSrc("app") || inSrc("pages") || has(...CONFIG_NAMES("next"));
    case "nuxt":
      return has(...CONFIG_NAMES("nuxt"), "app.vue") || folder("pages");
    case "sveltekit":
      return has(...CONFIG_NAMES("svelte")) || inSrc("routes");
    case "angular":
      return has("angular.json");
    case "remix":
    case "react-router":
      return has(...CONFIG_NAMES("remix"), ...CONFIG_NAMES("react-router")) || folder("app") && firstOf(io, io.path.join(dir, findFolder(entries, "app") ?? "app"), ["root"]) !== null;
    case "astro":
      return has(...CONFIG_NAMES("astro"));
    case "cra":
      return src !== void 0 && firstOf(io, io.path.join(dir, src), ["index"]) !== null;
    case "vue-cli":
      return has(...CONFIG_NAMES("vue")) || src !== void 0 && firstOf(io, io.path.join(dir, src), ["main"]) !== null;
    case "solidstart":
      return has(...CONFIG_NAMES("app"), ...CONFIG_NAMES("vite")) || src !== void 0 && firstOf(io, io.path.join(dir, src), ["entry-client"]) !== null;
    case "vite":
    case "plain":
      return has("index.html") || has(...CONFIG_NAMES("vite"));
    default:
      return exhaustive(framework);
  }
}
var WEB_LOOKED_FOR = "a package.json that depends on Next.js, Vite, Create React App, Nuxt, SvelteKit, Angular, Remix, React Router or Astro, and an index.html in this folder";
function webLanguage(io, root, web) {
  if (web.framework === "angular") return "ts";
  if (!isFile(io, io.path.join(root, "tsconfig.json"))) return "js";
  return web.entry === null || /\.[cm]?tsx?$/i.test(web.entry) ? "ts" : "js";
}

// src/detect/monorepo.ts
var ROOT_MARKERS = ["pnpm-workspace.yaml", "lerna.json", "nx.json", "turbo.json"];
var DEFAULT_GLOBS = ["apps/*", "packages/*"];
var SKIP = /* @__PURE__ */ new Set(["node_modules", ".git"]);
function isMonorepoRoot(io, dir) {
  const pkg = readPackage(io, dir);
  if (pkg && pkg.workspaces !== void 0) return true;
  return ROOT_MARKERS.some((name) => isFile(io, io.path.join(dir, name)));
}
function workspaceGlobs(io, dir) {
  const globs = [];
  const pkg = readPackage(io, dir);
  const workspaces = pkg?.workspaces;
  if (Array.isArray(workspaces)) globs.push(...workspaces.filter((g) => typeof g === "string"));
  else if (workspaces && typeof workspaces === "object" && Array.isArray(workspaces.packages)) {
    globs.push(...workspaces.packages.filter((g) => typeof g === "string"));
  }
  const pnpm = readText(io, io.path.join(dir, "pnpm-workspace.yaml"));
  if (pnpm !== null) {
    let inPackages = false;
    for (const raw of pnpm.split(/\r?\n/)) {
      if (/^packages\s*:/.test(raw)) inPackages = true;
      else if (/^\S/.test(raw)) inPackages = false;
      else if (inPackages) {
        const item = /^\s*-\s*['"]?([^'"#]+?)['"]?\s*(?:#.*)?$/.exec(raw);
        if (item) globs.push(item[1]);
      }
    }
  }
  const lerna = readText(io, io.path.join(dir, "lerna.json"));
  if (lerna !== null) {
    try {
      const parsed = JSON.parse(lerna);
      if (Array.isArray(parsed.packages)) globs.push(...parsed.packages.filter((g) => typeof g === "string"));
    } catch {
    }
  }
  return globs.length > 0 ? globs : DEFAULT_GLOBS;
}
function expand(io, root, glob) {
  const clean2 = glob.replace(/^\.\//, "").replace(/\/+$/, "");
  const star = clean2.search(/\/\*\*?$/);
  if (star < 0) return clean2.includes("*") ? [] : [io.path.join(root, ...clean2.split("/"))];
  const base = io.path.join(root, ...clean2.slice(0, star).split("/"));
  const deep = clean2.endsWith("/**");
  const found = [];
  const walk2 = (folder, depth) => {
    for (const entry of listDir(io, folder)) {
      if (!entry.directory || SKIP.has(entry.name)) continue;
      const full = io.path.join(folder, entry.name);
      found.push(full);
      if (deep && depth < 3) walk2(full, depth + 1);
    }
  };
  walk2(base, 1);
  return found;
}
function appCandidates(io, root, filter = "all") {
  const globs = workspaceGlobs(io, root);
  const excluded = globs.filter((g) => g.startsWith("!")).flatMap((g) => expand(io, root, g.slice(1)));
  const dirs = /* @__PURE__ */ new Set();
  for (const glob of globs) if (!glob.startsWith("!")) for (const dir of expand(io, root, glob)) dirs.add(dir);
  const result = [];
  for (const dir of dirs) {
    if (excluded.includes(dir) || !isDir(io, dir)) continue;
    const pkg = readPackage(io, dir);
    if (!pkg) continue;
    const deps = allDependencies(pkg);
    const rel5 = io.path.relative(root, dir).split(io.path.sep).join("/");
    if (deps.expo || deps["react-native"]) {
      if (filter !== "web") result.push({ dir, rel: rel5, kind: "mobile" });
    } else if (filter !== "mobile" && isWebApp(io, dir, pkg)) result.push({ dir, rel: rel5, kind: "web" });
  }
  return result.sort((a, b) => a.rel < b.rel ? -1 : a.rel > b.rel ? 1 : 0);
}

// src/detect/push.ts
var COMPATIBLE_PUSH = ["expo-notifications", "@react-native-firebase/messaging"];
var CONFLICTING_PUSH = [
  "react-native-onesignal",
  "onesignal-expo-plugin",
  "@notifee/react-native",
  "react-native-push-notification",
  "@react-native-community/push-notification-ios",
  "@braze/react-native-sdk",
  "react-native-appboy-sdk",
  "@ua/react-native-airship",
  "urbanairship-react-native"
];
function pushLibraries(dependencies) {
  const names = Object.keys(dependencies);
  const compatible = COMPATIBLE_PUSH.filter((name) => names.includes(name));
  const conflicting = CONFLICTING_PUSH.filter((name) => names.includes(name));
  const provider = names.includes("expo-notifications") ? "expo-notifications" : names.includes("@react-native-firebase/messaging") ? "@react-native-firebase/messaging" : null;
  return { compatible, conflicting, provider };
}

// src/detect/index.ts
var refuse = (io, message) => {
  io.err(`[espresso-notify] ${message}
`);
  return { ok: false, code: 1 };
};
var ROOT_COMPONENTS = [
  "App.tsx",
  "App.ts",
  "App.jsx",
  "App.js",
  "app/_layout.tsx",
  "app/_layout.ts",
  "app/_layout.jsx",
  "app/_layout.js",
  "src/App.tsx",
  "src/App.ts",
  "src/App.jsx",
  "src/App.js",
  "src/app/_layout.tsx",
  "src/app/_layout.jsx",
  "src/app/_layout.js",
  "index.tsx",
  "index.ts",
  "index.jsx",
  "index.js"
];
function findLanguage(io, root) {
  let rootComponent = null;
  for (const candidate of ROOT_COMPONENTS) {
    let dir = root;
    let found = null;
    const parts = candidate.split("/");
    for (let i = 0; i < parts.length; i += 1) {
      const last = i === parts.length - 1;
      const hit = listDir(io, dir).find((entry) => entry.directory === !last && entry.name.toLowerCase() === parts[i].toLowerCase());
      if (!hit) break;
      dir = io.path.join(dir, hit.name);
      if (last) found = dir;
    }
    if (found) {
      rootComponent = io.path.relative(root, found).split(io.path.sep).join("/");
      break;
    }
  }
  const hasTsconfig = isFile(io, io.path.join(root, "tsconfig.json"));
  const language = hasTsconfig && (rootComponent === null || /\.tsx?$/i.test(rootComponent)) ? "ts" : "js";
  return { language, rootComponent };
}
async function chooseOne(io, question, choices) {
  choices.forEach((choice, index) => io.out(`  ${index + 1}) ${choice}
`));
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const answer = (await io.ask(`${question} [1-${choices.length}] `)).trim();
    if (answer === "") return null;
    const n = Number(answer);
    if (Number.isInteger(n) && n >= 1 && n <= choices.length) return n - 1;
  }
  return null;
}
async function resolveApp(io, options, forced) {
  const interactive = isInteractive(io) && !options.yes;
  if (options.app !== void 0) {
    const root = io.path.resolve(io.cwd, options.app);
    if (!isInside(io, io.cwd, root) || !isInsideReal(io, io.cwd, root)) return fail(io, "`--app` must be a folder inside the current folder.");
    if (!isDir(io, root)) return fail(io, "`--app` is not a folder.");
    if (!isFile(io, io.path.join(root, "package.json"))) return fail(io, "`--app` has no package.json.");
    return { root };
  }
  const pkg = readPackage(io, io.cwd);
  const deps = pkg ? allDependencies(pkg) : {};
  if (pkg && (deps.expo || deps["react-native"])) return { root: io.cwd };
  if (!isMonorepoRoot(io, io.cwd)) return { root: io.cwd };
  const candidates2 = appCandidates(io, io.cwd, forced === void 0 ? "all" : forced.kind === "web" ? "web" : "mobile").filter((candidate) => isInside(io, io.cwd, candidate.dir) && isInsideReal(io, io.cwd, candidate.dir));
  if (candidates2.length === 0) return { root: io.cwd };
  if (candidates2.length === 1) {
    io.out(`This is a monorepo. Using the only app in it: ${candidates2[0].rel}
`);
    return { root: candidates2[0].dir };
  }
  if (!interactive) {
    io.err("[espresso-notify] This is a monorepo with more than one app. Run again with `--app <folder>`, one of:\n");
    for (const candidate of candidates2) io.err(`  ${candidate.rel}
`);
    return { code: 1 };
  }
  io.out("This is a monorepo. Which app should the wizard set up?\n");
  const picked = await chooseOne(io, "App", candidates2.map((c) => c.rel));
  if (picked === null) return fail(io, "No app chosen. Nothing was changed.");
  return { root: candidates2[picked].dir };
}
function fail(io, message) {
  io.err(`[espresso-notify] ${message}
`);
  return { code: 1 };
}
async function detectProject(io, options, forced) {
  const resolved = await resolveApp(io, options, forced);
  if ("code" in resolved) return { ok: false, code: 1 };
  const root = resolved.root;
  const pkg = readPackage(io, root);
  const forcedWeb = forced?.kind === "web";
  if (!pkg && !forcedWeb) return refuse(io, "There is no package.json here (or it cannot be read). Run the wizard in the folder of your app.");
  const deps = pkg ? allDependencies(pkg) : {};
  const hasExpo = Boolean(deps.expo);
  const hasRn = Boolean(deps["react-native"]);
  let kind = hasExpo ? "expo" : "bare";
  let web;
  if (forcedWeb) {
    web = detectWeb(io, root, pkg, true) ?? void 0;
    if (!web) return refuse(io, `\`${forced.label}\` needs a web app, and none was found here. The wizard looked for ${WEB_LOOKED_FOR}.`);
    kind = "web";
  } else if (!hasExpo && !hasRn) {
    if (!forced && !options.mode) web = detectWeb(io, root, pkg, false) ?? void 0;
    if (!web) return refuse(io, `This is neither an Expo nor a React Native app: neither \`expo\` nor \`react-native\` is a dependency.${forced || options.mode ? "" : " For a web app, use `-i web`."}`);
    kind = "web";
  }
  if (web?.floorProblem) return refuse(io, web.floorProblem);
  if (web) io.out(`${web.notes.map((note) => `${note}
`).join("")}`);
  const wanted = web ? void 0 : forced ?? (options.mode ? { kind: options.mode, label: `--mode ${options.mode}` } : void 0);
  if (wanted) {
    if (wanted.kind === "expo" && !hasExpo) {
      return refuse(io, `\`${wanted.label}\` needs \`expo\` in package.json, and it is not there.${hasRn ? " This app has react-native without Expo." : ""}`);
    }
    if (wanted.kind === "bare" && !hasRn) return refuse(io, `\`${wanted.label}\` needs \`react-native\` in package.json, and it is not there.`);
    kind = wanted.kind;
  }
  const expo2 = hasExpo ? expoSdkMajor(io, root, deps.expo) : null;
  if (kind === "expo" && expo2 !== null && expo2 < EXPO_FLOOR) {
    return refuse(io, `Expo SDK ${expo2} is too old. The wizard needs Expo SDK ${EXPO_FLOOR} or newer.`);
  }
  const rn = hasRn ? reactNativeVersion(io, root, deps["react-native"]) : null;
  if (kind === "bare" && rn !== null && belowReactNativeFloor(rn)) {
    return refuse(io, `React Native ${rn.version} is too old. The wizard needs React Native 0.${RN_FLOOR.minor} or newer.`);
  }
  let packageManager;
  if (options.pm) packageManager = options.pm;
  else if (web && !pkg) packageManager = "npm";
  else {
    const found = findManager(io, root);
    if (found.kind === "found") packageManager = found.manager;
    else if (found.kind === "none") {
      packageManager = "npm";
      io.out("No lock file found; using npm. Pass `--pm` to choose another package manager.\n");
    } else if (isInteractive(io) && !options.yes) {
      io.out(`Several lock files are here (${found.files.join(", ")}). Which package manager does the app use?
`);
      const picked = await chooseOne(io, "Package manager", found.managers);
      if (picked === null) return refuse(io, "No package manager chosen. Nothing was changed.");
      packageManager = found.managers[picked];
    } else {
      return refuse(io, `Several lock files are here (${found.files.join(", ")}). Run again with \`--pm ${found.managers.join("|")}\`.`);
    }
  }
  const { language, rootComponent } = web ? { language: webLanguage(io, root, web), rootComponent: null } : findLanguage(io, root);
  const push = pushLibraries(deps);
  return { ok: true, detection: { root, kind, pkg: pkg ?? {}, expoSdk: expo2, reactNative: rn, packageManager, language, rootComponent, push, ...web ? { web } : {} } };
}

// src/engine/undo.ts
var import_parser2 = __toESM(require_lib());

// src/engine/legacy-marks.ts
var LEGACY_COPIES_FOLDER = ".espresso-notify-backup";
var LINE = /^[ \t]*(?:\/\/|#|<!--)[ \t]*espresso-notify:(begin|end)(?:[ \t]+([a-z0-9][a-z0-9-]*))?[ \t]*(?:-->)?[ \t]*$/;
function findLegacyBlocks(text) {
  const blocks = [];
  const problems = [];
  let open = null;
  let offset = 0;
  let number = 0;
  for (const raw of text.match(/[^\n]*\n|[^\n]+/g) ?? []) {
    number += 1;
    const skip = offset === 0 && raw.startsWith("\uFEFF") ? 1 : 0;
    const mark = LINE.exec(raw.slice(skip).replace(/\r?\n$/, ""));
    const start2 = offset + skip;
    if (mark && mark[1] === "begin") {
      if (open) problems.push(`the block "${open.name}" at line ${open.line} never ends`);
      open = { name: mark[2] ?? "", start: start2, line: number };
    } else if (mark && mark[1] === "end") {
      if (!open) problems.push(`an end mark at line ${number} has no start`);
      else {
        blocks.push({ name: open.name, start: open.start, end: offset + raw.length, line: open.line });
        open = null;
      }
    }
    offset += raw.length;
  }
  if (open) problems.push(`the block "${open.name}" at line ${open.line} never ends`);
  return { blocks, problems };
}
var LEGACY_NOTICE = "a block from the previous version of the wizard";
function legacyDecision(text, item) {
  const legacy = findLegacyBlocks(text).blocks.filter((block) => item.names.includes(block.name));
  if (legacy.length === 0) return null;
  const marks = findBlocks(text, item.comment);
  const mine = marks.blocks.some((block) => item.tags.includes(block.tag)) || marks.malformed.some((problem) => problem.tag !== void 0 && item.tags.includes(problem.tag));
  const manual13 = (why) => ({ kind: "manual", why: `${item.label}: ${why}`, snippet: item.snippet, file: item.label });
  if (mine) {
    return manual13(`it has ${LEGACY_NOTICE} and a block of this version for the same item, so the marks cannot be trusted and the wizard inserted nothing. Remove one of them (\`git diff\` shows what each wrote).`);
  }
  const found = new Set(legacy.map((block) => block.name));
  const missing = item.names.filter((name) => !found.has(name));
  if (missing.length > 0) {
    return manual13(`it has ${LEGACY_NOTICE} for ${[...found].join(", ")} but not for ${missing.join(", ")}, so the wizard did not add to it.`);
  }
  return { kind: "already", why: `${item.label} has ${LEGACY_NOTICE} (${[...found].join(", ")}), without a hash. It counts as done and the wizard leaves it as it is.` };
}
var legacyChecks = (items) => items.flatMap((item) => item.result.kind === "already" && item.result.why.includes(LEGACY_NOTICE) ? [`Check ${item.result.why}`] : []);
var extensions2 = new Set(SCAN_EXTENSIONS);
var skipped = new Set(SCAN_SKIP_FOLDERS.map((name) => name.toLowerCase()));
function* candidates(io, root) {
  let visited = 0;
  const walk2 = function* (folder) {
    let entries;
    try {
      entries = io.fs.readdirSync(folder, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of [...entries].sort((a, b) => a.name < b.name ? -1 : 1)) {
      visited += 1;
      if (visited > MAX_SCAN_FILES) return;
      const full = io.path.join(folder, entry.name);
      if (entry.isDirectory()) {
        if (!skipped.has(entry.name.toLowerCase())) yield* walk2(full);
      } else if (entry.isFile() && (entry.name === "Podfile" || extensions2.has(io.path.extname(entry.name).toLowerCase()))) {
        yield full;
      }
    }
  };
  yield* walk2(root);
}
var kindOf = (file) => /\.(?:plist|entitlements|xml)$/i.test(file) ? "xml" : "none";
var legacyUndoHandler = {
  name: "legacy-marks",
  async collect(io, root) {
    const files = [];
    for (const file of candidates(io, root)) {
      let text;
      try {
        if (io.fs.statSync(file).size > MAX_SCAN_FILE_BYTES) continue;
        const bytes = io.fs.readFileSync(file);
        text = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes);
      } catch {
        continue;
      }
      if (!text.includes("espresso-notify:")) continue;
      const { blocks, problems } = findLegacyBlocks(text);
      const rel5 = io.path.relative(root, file);
      const item = { file, rel: rel5, auto: [], asks: [], manual: [], check: kindOf(file), tags: [] };
      for (const problem of problems) item.manual.push({ why: `${rel5}: ${problem}; the file is left as it is` });
      if (blocks.length > 0) {
        const asBlocks = blocks.map((block) => ({ tag: block.name || "block", sha: "", start: block.start, end: block.end, body: "", bodyHash: "", intact: true, line: block.line }));
        const splices = removeBlocks(text, asBlocks).splices;
        item.asks.push({
          splices,
          why: `${rel5}: ${blocks.length > 1 ? "the blocks" : "the block"} ${blocks.map((block) => `"${block.name || "unnamed"}"`).join(", ")} come${blocks.length > 1 ? "" : "s"} from the previous version of the wizard and ${blocks.length > 1 ? "have" : "has"} no hash, so nothing proves ${blocks.length > 1 ? "they are" : "it is"} as the wizard wrote ${blocks.length > 1 ? "them" : "it"}`
        });
      }
      if (item.asks.length > 0 || item.manual.length > 0) files.push(item);
    }
    return files;
  }
};

// src/engine/shell-path.ts
var CONTROL = /[\u0000-\u001f\u007f-\u009f\u2028\u2029]/;
var GIT_GLOB = /[*?[\\]/;
var WINDOWS_UNSAFE = /[&|<>^()$`"'%!;‘’‚‛“”„]/;
function shellPath(rel5, platform) {
  if (CONTROL.test(rel5) || GIT_GLOB.test(rel5)) return null;
  if (/^[\w+=:./-]+$/.test(rel5)) return rel5;
  if (platform === "win32") return WINDOWS_UNSAFE.test(rel5) ? null : `"${rel5}"`;
  return `'${rel5.replace(/'/g, "'\\''")}'`;
}
var MOVES_TERMINAL = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\u2028\u2029]/g;
var safeTerminal = (text) => text.replace(MOVES_TERMINAL, "?");

// src/engine/undo.ts
var handlers = [];
function registerUndoHandler(handler) {
  handlers.push(handler);
  return () => {
    const at = handlers.indexOf(handler);
    if (at >= 0) handlers.splice(at, 1);
  };
}
var WIZARD_PACKAGES = [
  "@espresso-notify/react-native",
  "@espresso-notify/web",
  "expo-notifications",
  "expo-constants",
  "expo-device",
  "expo-application",
  "expo-localization",
  "expo-secure-store",
  "@react-native-firebase/app",
  "@react-native-firebase/messaging",
  "react-native-notify-kit"
];
var REMOVE_COMMANDS = { npm: "npm uninstall", yarn: "yarn remove", pnpm: "pnpm remove", bun: "bun remove" };
var decoder = () => new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
function readText2(io, file) {
  try {
    const bytes = io.fs.readFileSync(file);
    return { bytes, text: decoder().decode(bytes) };
  } catch {
    return null;
  }
}
function kindOf2(file) {
  const extension = /\.([a-z]+)$/i.exec(file)?.[1]?.toLowerCase();
  if (extension && ["ts", "tsx", "js", "jsx", "mjs", "cjs"].includes(extension)) return "js";
  if (extension && ["plist", "entitlements", "xml"].includes(extension)) return "xml";
  return "none";
}
function parsesAsScript(text) {
  for (const plugins of [["jsx", "typescript"], ["typescript"], ["jsx"]]) {
    try {
      (0, import_parser2.parse)(text, { sourceType: "unambiguous", plugins: [...plugins] });
      return true;
    } catch {
    }
  }
  return false;
}
var TAG = /<(\/?)([A-Za-z_][\w:.-]*)((?:\s+[\w:.-]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>/y;
function xmlWellFormed(text) {
  const open = [];
  let at = 0;
  for (; ; ) {
    const lt = text.indexOf("<", at);
    if (lt < 0) return open.length === 0;
    const skip = (opener, closer) => {
      if (!text.startsWith(opener, lt)) return false;
      const end = text.indexOf(closer, lt + opener.length);
      if (end < 0) at = -1;
      else at = end + closer.length;
      return true;
    };
    if (skip("<!--", "-->") || skip("<![CDATA[", "]]>") || skip("<?", "?>") || skip("<!", ">")) {
      if (at < 0) return false;
      continue;
    }
    TAG.lastIndex = lt;
    const tag = TAG.exec(text);
    if (!tag) return false;
    if (tag[1]) {
      if (open.pop() !== tag[2]) return false;
    } else if (!tag[4]) {
      open.push(tag[2]);
    }
    at = TAG.lastIndex;
  }
}
function describe(problem) {
  const where = `line ${problem.line}`;
  switch (problem.kind) {
    case "unclosed":
      return `the block "${problem.tag}" starts at ${where} and never ends`;
    case "orphan-end":
      return `the end mark of "${problem.tag}" at ${where} has no start`;
    case "mismatched-end":
      return `the marks of "${problem.tag}" at ${where} do not pair up`;
    case "nested":
      return `the block "${problem.tag}" at ${where} sits inside another block`;
    case "duplicate-tag":
      return `the tag "${problem.tag}" is written twice (from ${where})`;
    case "bad-header":
      return `the header at ${where} is not written the way the wizard writes it`;
    default:
      return `a mark at ${where} is not written the way the wizard writes it`;
  }
}
function withoutAstroScripts(text, blocks, splices) {
  return splices.map((splice, index) => {
    const block = blocks[index];
    if (!block) return splice;
    const before = /(^|\n)(<script>[ \t]*\r?\n)$/.exec(text.slice(0, block.start));
    const after = /^<\/script>[ \t]*(\r?\n|$)/.exec(text.slice(block.end));
    if (!before || !after) return splice;
    let start2 = block.start - before[2].length;
    const end = block.end + after[0].length;
    if (after[1] === "" && start2 > 0 && text[start2 - 1] === "\n") start2 -= text[start2 - 2] === "\r" ? 2 : 1;
    return { start: byteOffset(text, start2), end: byteOffset(text, end), text: "", why: `remove the script that loaded the client` };
  });
}
function fromMarks(io, root, marked) {
  const item = { file: marked.path, rel: marked.rel, auto: [], asks: [], manual: [], check: kindOf2(marked.path), tags: [] };
  for (const problem of marked.malformed) item.manual.push({ why: `${marked.rel}: ${describe(problem)}; the file is left as it is` });
  const read = readText2(io, marked.path);
  if (!read) {
    item.manual.push({ why: `${marked.rel} could not be read` });
    return item;
  }
  if (marked.created) {
    item.remove = { proven: marked.created.intact, folder: marked.created.dir === "new" };
    return item;
  }
  const { blocks } = findBlocks(read.text);
  const { splices, edited } = removeBlocks(read.text, blocks);
  item.auto = /\.astro$/i.test(marked.path) ? withoutAstroScripts(read.text, blocks.filter((block) => block.intact), splices) : splices;
  item.tags = blocks.filter((block) => block.intact).map((block) => block.tag);
  if (edited.length > 0) {
    const asAsked = removeBlocks(read.text, edited.map((block) => ({ ...block, intact: true }))).splices;
    item.asks.push({
      splices: asAsked,
      why: `${marked.rel}: the block ${edited.map((block) => `"${block.tag}"`).join(", ")} was edited after the wizard wrote it`,
      tags: edited.map((block) => block.tag)
    });
  }
  return item;
}
function fromJson(io, root, entries, otherMarks) {
  const files = [];
  for (const wanted of ["app.config.json", "app.json"]) {
    const name = findFile(entries, [wanted]);
    if (!name) continue;
    const file = io.path.join(root, name);
    const read = readText2(io, file);
    if (!read || !read.text.includes(JSON.stringify(PLUGIN))) continue;
    const result = removePluginFromJsonText(read.text, name);
    const item = { file, rel: name, auto: [], asks: [], manual: [], check: "json" };
    if (result.kind === "edit") {
      if (otherMarks) item.auto = result.splices;
      else item.asks.push({ splices: result.splices, why: `${name}: the plugin line is the only trace of the wizard, and it may have been written by hand`, snippet: JSON.stringify(PLUGIN) });
    } else if (result.kind === "manual") {
      item.manual.push({ why: result.why, snippet: result.snippet });
    } else {
      continue;
    }
    files.push(item);
  }
  return files;
}
function exists(io, path) {
  try {
    io.fs.statSync(path);
    return true;
  } catch {
    return false;
  }
}
function managerOf(io, root, asked) {
  if (asked) return asked;
  const found = [
    ["npm", ["package-lock.json", "npm-shrinkwrap.json"]],
    ["yarn", ["yarn.lock"]],
    ["pnpm", ["pnpm-lock.yaml"]],
    ["bun", ["bun.lock", "bun.lockb"]]
  ].filter(([, locks]) => locks.some((lock) => exists(io, io.path.join(root, lock))));
  return found.length === 1 ? found[0][0] : "npm";
}
function insideGit(io, root) {
  for (let dir = io.path.resolve(root); ; ) {
    if (exists(io, io.path.join(dir, ".git"))) return true;
    const parent = io.path.dirname(dir);
    if (parent === dir) return false;
    dir = parent;
  }
}
function packagesIn(io, root) {
  const read = readText2(io, io.path.join(root, "package.json"));
  if (!read) return [];
  try {
    const json = JSON.parse(read.text.replace(/^﻿/, ""));
    const listed = { ...json.dependencies, ...json.devDependencies };
    return WIZARD_PACKAGES.filter((name) => name in listed);
  } catch {
    return [];
  }
}
function problemWith(item, original, result, tags) {
  if (item.check === "js" && parsesAsScript(original) && !parsesAsScript(result)) return "the file would no longer parse";
  if (item.check === "xml" && xmlWellFormed(original) && !xmlWellFormed(result)) return "the file would no longer be well formed";
  if (item.check === "json") {
    try {
      JSON.parse(original.replace(/^﻿/, ""));
      JSON.parse(result.replace(/^﻿/, ""));
    } catch {
      return "the file would no longer be valid JSON";
    }
  }
  if (tags.length > 0) {
    const again = findBlocks(result);
    const left = tags.filter((tag) => again.blocks.some((block) => block.tag === tag) || again.malformed.some((problem) => problem.tag === tag));
    if (left.length > 0) return `the marks of ${left.map((tag) => `"${tag}"`).join(", ")} would still be there`;
  }
  return null;
}
function deletionDiff(rel5, original) {
  const diff = diffFromSplices(rel5, original, [{ start: 0, end: original.length, text: "", why: "delete the file" }]);
  return diff === "" ? `--- a/${rel5}
+++ /dev/null
` : diff.replace(`+++ b/${rel5}`, "+++ /dev/null");
}
async function undo(io, args) {
  const root = args.app ? io.path.resolve(io.cwd, args.app) : io.cwd;
  const interactive = io.isTTY && !args.yes && !args.dryRun;
  const out = (text) => io.out(safeTerminal(text));
  let marked;
  try {
    marked = await scanMarks(io, root);
  } catch (error) {
    if (error instanceof MarkError) {
      io.err(`${error.message}
`);
      return 2;
    }
    throw error;
  }
  const files = marked.map((entry) => fromMarks(io, root, entry));
  for (const handler of handlers) files.push(...await handler.collect(io, root));
  let entries = [];
  try {
    entries = io.fs.readdirSync(root, { withFileTypes: true }).map((entry) => ({ name: entry.name, directory: entry.isDirectory() }));
  } catch {
  }
  files.push(...fromJson(io, root, entries, files.length > 0));
  files.sort((a, b) => a.rel < b.rel ? -1 : a.rel > b.rel ? 1 : 0);
  if (files.length === 0) {
    out(`There is nothing to undo: the wizard left no marks under ${root}.
`);
    out("If you changed files since, `git status` lists them and `git checkout -- <files>` puts a file back as of the last commit.\n");
    return 1;
  }
  const changed = [];
  const deleted = [];
  const folders = [];
  const left = [];
  let acceptAll = false;
  const approve = async (question, defaultYes, allowAll) => {
    if (!interactive) return false;
    if (allowAll && acceptAll) return true;
    const answer = await io.confirm(question, { defaultYes, allowAll });
    if (answer === "all") acceptAll = true;
    return answer !== "no";
  };
  out(args.dryRun ? "Dry run: nothing is written, created or deleted.\n" : "Undoing what the setup wizard added.\n");
  for (const item of files) {
    for (const note of item.manual) left.push({ rel: item.rel, ...note });
    const read = readText2(io, item.file);
    if (item.remove) {
      if (!read) {
        left.push({ rel: item.rel, why: `${item.rel} could not be read` });
        continue;
      }
      out(`${deletionDiff(item.rel, read.bytes)}`);
      const proven = item.remove.proven;
      const may = proven ? !interactive || await approve(`Delete ${item.rel}, which the wizard created?`, true, true) : await approve(`${item.rel} was edited after the wizard created it. Delete it anyway?`, false, false);
      if (!may) {
        left.push({ rel: item.rel, why: proven ? `${item.rel} was kept` : `${item.rel} was edited after the wizard created it, so it was kept` });
        continue;
      }
      if (args.dryRun) {
        deleted.push(item.rel);
        continue;
      }
      try {
        io.fs.unlinkSync(item.file);
        deleted.push(item.rel);
        if (item.remove.folder) {
          const folder = io.path.dirname(item.file);
          const inside = io.path.relative(root, folder);
          if (inside !== "" && !inside.startsWith("..") && !io.path.isAbsolute(inside)) {
            try {
              io.fs.rmdirSync(folder);
              folders.push(inside);
            } catch {
            }
          }
        }
      } catch (error) {
        left.push({ rel: item.rel, why: `${item.rel} could not be deleted (${error.code ?? "error"})` });
      }
      continue;
    }
    if (item.auto.length === 0 && item.asks.length === 0) continue;
    if (!read) {
      left.push({ rel: item.rel, why: `${item.rel} could not be read` });
      continue;
    }
    try {
      for (const group of [item.auto, ...item.asks.map((ask) => ask.splices)]) applySplices(read.bytes, group);
    } catch (error) {
      if (!(error instanceof SpliceError)) throw error;
      left.push({ rel: item.rel, why: `${item.rel} was not changed: ${error.message}` });
      continue;
    }
    let splices = [];
    const removedTags = [];
    if (item.auto.length > 0) {
      out(diffFromSplices(item.rel, read.bytes, item.auto));
      if (!interactive || await approve(`Remove the lines the wizard added to ${item.rel}?`, true, true)) {
        splices = [...item.auto];
        removedTags.push(...item.tags ?? []);
      } else {
        left.push({ rel: item.rel, why: `${item.rel} was left as it is` });
      }
    }
    for (const ask of item.asks) {
      out(diffFromSplices(item.rel, read.bytes, ask.splices));
      if (await approve(`${ask.why}. Remove it anyway?`, false, false)) {
        splices.push(...ask.splices);
        removedTags.push(...ask.tags ?? []);
      } else {
        left.push({ rel: item.rel, why: `${ask.why}; it was left as it is`, snippet: ask.snippet });
      }
    }
    if (splices.length === 0) continue;
    if (args.dryRun) {
      changed.push(item.rel);
      continue;
    }
    let result;
    try {
      result = applySplices(read.bytes, splices);
    } catch (error) {
      if (!(error instanceof SpliceError)) throw error;
      left.push({ rel: item.rel, why: `${item.rel}: ${error.message}` });
      continue;
    }
    const resultText = decoder().decode(result);
    const problem = problemWith(item, read.text, resultText, removedTags);
    if (problem) {
      left.push({ rel: item.rel, why: `${item.rel} was not changed: ${problem}` });
      continue;
    }
    try {
      await writeFileAtomic(io, item.file, result, { root });
    } catch (error) {
      if (!(error instanceof WriteError)) throw error;
      left.push({ rel: item.rel, why: error.message });
      continue;
    }
    const written = readText2(io, item.file);
    if (!written || !written.bytes.equals(result)) {
      let restored = false;
      try {
        await writeFileAtomic(io, item.file, read.bytes, { root });
        restored = readText2(io, item.file)?.bytes.equals(read.bytes) ?? false;
      } catch {
      }
      left.push({
        rel: item.rel,
        why: restored ? `${item.rel} did not read back as expected, so it was put back as it was` : `${item.rel} did not read back as expected and could not be put back: ${restoreHint(item.rel, io.platform)}`
      });
      continue;
    }
    changed.push(item.rel);
  }
  if (!args.dryRun) {
    for (const handler of handlers) if (handler.cleanup) folders.push(...await handler.cleanup(io, root, { deleted, folders }));
  }
  report(io, root, args, { changed, deleted, folders, left });
  return left.length > 0 ? 2 : 0;
}
function restoreHint(rel5, platform) {
  const named = shellPath(rel5, platform);
  return named === null ? "restore it with your Git client" : `run \`git checkout -- ${named}\``;
}
function report(io, root, args, result) {
  const out = (text) => io.out(safeTerminal(text));
  const verb = args.dryRun ? "Would change" : "Changed";
  if (result.changed.length > 0) out(`${verb}:
${result.changed.map((rel5) => `  ${rel5}
`).join("")}`);
  if (result.deleted.length > 0) out(`${args.dryRun ? "Would delete" : "Deleted"}:
${result.deleted.map((rel5) => `  ${rel5}
`).join("")}`);
  if (result.folders.length > 0) out(`Removed the empty folder${result.folders.length > 1 ? "s" : ""} the wizard created:
${result.folders.map((rel5) => `  ${rel5}
`).join("")}`);
  if (result.left.length > 0) {
    out(`${result.left.length} thing${result.left.length > 1 ? "s" : ""} left for you:
`);
    for (const item of result.left) {
      out(`  - ${item.why}
`);
      if (item.snippet) out(`    remove this line by hand: ${item.snippet}
`);
    }
  }
  if (exists(io, io.path.join(root, LEGACY_COPIES_FOLDER))) {
    out(`The folder ${LEGACY_COPIES_FOLDER}/ holds the copies the previous version of the wizard made. This version did not read or change it; it is yours, and so is the line about it in the ignore file of Git.
`);
  }
  if (args.dryRun) {
    out("Dry run: nothing was written.\n");
    return;
  }
  out("Not touched: package.json, the lock file, Podfile.lock, node_modules and Pods.\n");
  const present = packagesIn(io, root);
  if (present.length > 0) {
    out(`To remove the packages the wizard installs, run: ${REMOVE_COMMANDS[managerOf(io, root, args.pm)]} ${present.join(" ")}
`);
    if (exists(io, io.path.join(root, "ios", "Podfile"))) out("then run `pod install` in the ios folder.\n");
    out("`git diff package.json` shows which of them you already had.\n");
  }
  out("These values of your app stay, because they are yours: ios.bundleIdentifier, android.package, googleServicesFile and extra.eas.projectId.\n");
  if (insideGit(io, root)) {
    const touched = [...result.changed, ...result.deleted];
    const named = touched.map((rel5) => shellPath(rel5, io.platform));
    if (named.some((name) => name === null)) {
      out("`git diff` shows what changed. A file name with a character that a shell or Git reads as more than a name has no safe `git checkout` line, so none is printed: put those files back with your Git client.\n");
    } else {
      out(`\`git diff\` shows what changed, and \`git checkout -- ${touched.length > 0 ? named.join(" ") : "<files>"}\` puts a file back as of the last commit.
`);
    }
  }
}

// src/version.ts
var WIZARD_VERSION = "0.2.0";

// src/login/network.ts
var REQUEST_TIMEOUT_MS = 1e4;
var DNS = /* @__PURE__ */ new Set(["ENOTFOUND", "EAI_AGAIN", "EAI_NODATA", "EAI_FAIL"]);
var REFUSED = /* @__PURE__ */ new Set(["ECONNREFUSED", "ECONNRESET", "ENETUNREACH", "EHOSTUNREACH", "ENETDOWN", "EPIPE", "UND_ERR_SOCKET", "ETIMEDOUT", "UND_ERR_CONNECT_TIMEOUT"]);
function classifyFailure(error) {
  const seen = [];
  for (let current = error; current && typeof current === "object" && !seen.includes(current); current = current.cause) {
    seen.push(current);
    const { code, name } = current;
    if (name === "AbortError" || name === "TimeoutError") return "timeout";
    if (typeof code === "string") {
      if (DNS.has(code)) return "dns";
      if (REFUSED.has(code)) return "refused";
      if (/CERT|TLS|SSL|SELF_SIGNED|UNABLE_TO_VERIFY/.test(code)) return "tls";
    }
  }
  return "other";
}
function retryAfterMs(value, now) {
  if (!value) return null;
  const seconds = Number(value);
  if (Number.isFinite(seconds) && seconds >= 0) return Math.round(seconds * 1e3);
  const date = Date.parse(value);
  return Number.isNaN(date) ? null : Math.max(0, date - now);
}
async function postJson(io, url, body, config = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), config.timeoutMs ?? REQUEST_TIMEOUT_MS);
  try {
    const response = await io.fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json", "Accept-Language": "en" },
      body: JSON.stringify(body),
      signal: controller.signal,
      redirect: "error"
    });
    let parsed = null;
    try {
      parsed = await response.json();
    } catch {
      parsed = null;
    }
    return { kind: "reply", status: response.status, body: parsed, retryAfterMs: retryAfterMs(response.headers.get("retry-after"), io.now()) };
  } catch (error) {
    return { kind: "failure", failure: controller.signal.aborted ? "timeout" : classifyFailure(error) };
  } finally {
    clearTimeout(timer);
  }
}
function codeOf3(body) {
  const code = body && typeof body === "object" ? body.code : void 0;
  return typeof code === "string" ? code : null;
}
function describeFailure(failure) {
  switch (failure) {
    case "dns":
      return "the address of the Espresso Notify API could not be found (DNS)";
    case "tls":
      return "the secure connection to the Espresso Notify API failed (certificate)";
    case "timeout":
      return "the Espresso Notify API did not answer in time";
    case "refused":
      return "the connection to the Espresso Notify API was refused or dropped";
    default:
      return "the Espresso Notify API could not be reached";
  }
}

// src/login/pkce.ts
var import_node_crypto4 = require("node:crypto");
var base64url = (bytes) => Buffer.from(bytes).toString("base64url");
function newVerifier(randomBytes2) {
  return base64url(randomBytes2(32));
}
function challengeOf(verifier) {
  return base64url((0, import_node_crypto4.createHash)("sha256").update(verifier, "ascii").digest());
}
function osFamily(platform) {
  return platform === "darwin" || platform === "linux" || platform === "win32" ? platform : "other";
}

// src/login/index.ts
var PLACEHOLDER_KEY = "pk_live_xxxxxxxxxxxx";
var CLIENT_NAME = "@espresso-notify/wizard";
var POLL_INTERVAL_MS = 3e3;
var SLOW_DOWN_EXTRA_MS = 5e3;
var MAX_INTERVAL_MS = 3e4;
var POLL_BUDGET_MS = 6e5;
var START_ATTEMPTS = 3;
var KEY_ENV = "ESPRESSO_PUBLIC_KEY";
var OFFICIAL_API = "https://api.espressonotify.com";
var SESSION_ID = /^[A-Za-z0-9_-]{43}$/;
function isLoopback(host) {
  return host === "localhost" || host === "127.0.0.1" || host === "[::1]";
}
function resolveEndpoints(io, options, base) {
  const resolved = { ...base };
  const take = (flag, value, field) => {
    if (value === void 0) return true;
    let url;
    try {
      url = new URL(value);
    } catch {
      io.err(`[espresso-notify] \`${flag}\` is not a valid address.
`);
      return false;
    }
    if (!(url.protocol === "https:" || url.protocol === "http:" && isLoopback(url.hostname) || url.protocol === "https:" && isLoopback(url.hostname))) {
      io.err(`[espresso-notify] \`${flag}\` must be an https address (or http on localhost).
`);
      return false;
    }
    if (url.username || url.password) {
      io.err(`[espresso-notify] \`${flag}\` must not carry a user name or a password.
`);
      return false;
    }
    resolved[field] = url.origin;
    if (url.origin !== new URL(base[field] || value).origin) io.out(`Note: ${url.origin} is not the official ${field === "api" ? "API" : "dashboard"} address.
`);
    return true;
  };
  if (!take("--panel-url", options.panelUrl, "panel") || !take("--api-url", options.apiUrl, "api")) return null;
  if (!resolved.api) resolved.api = OFFICIAL_API;
  return resolved;
}
var stop = (io, code, message) => {
  io.err(`[espresso-notify] ${message}
`);
  return { ok: false, code };
};
function readOrigins(value) {
  if (!Array.isArray(value)) return void 0;
  return value.filter((entry) => typeof entry === "string" && entry.length > 0 && entry.length <= 255).slice(0, 50);
}
function readApproved(body) {
  if (!body || typeof body !== "object") return null;
  const b = body;
  if (typeof b.public_key !== "string") return null;
  const name = (value) => value && typeof value === "object" && typeof value.name === "string" ? value.name : void 0;
  const c = b.credentials;
  return {
    key: b.public_key,
    organization: name(b.organization),
    project: name(b.project),
    credentials: c && typeof c === "object" ? { fcm: c.fcm === true, apns: c.apns === true, expo: c.expo === true } : void 0,
    billing: b.billing === "past_due" ? "past_due" : b.billing === "ok" ? "ok" : void 0,
    webPush: typeof b.web_push === "boolean" ? b.web_push : void 0,
    originsAdded: readOrigins(b.origins_added)
  };
}
var isTransient = (reply) => reply.kind === "failure" || reply.status >= 500;
var canOpenBrowser = (io) => io.isTTY && !isCi(io.env.CI) && !io.env.SSH_CONNECTION && !io.env.SSH_TTY;
async function browserLogin(io, endpoints, state, config = {}) {
  const verifier = newVerifier(io.randomBytes);
  const startBody = {
    challenge: challengeOf(verifier),
    client: { name: CLIENT_NAME, version: WIZARD_VERSION, os: osFamily(io.platform) },
    // The web flow adds these two fields and nothing else (SWW-04.4): no folder, package, file name or framework.
    ...config.web ? { integration: "web", origins: [...config.web.origins] } : {}
  };
  let start2 = await postJson(io, `${endpoints.api}/api/cli-auth/sessions`, startBody, config);
  for (let attempt = 1; attempt < START_ATTEMPTS && isTransient(start2); attempt += 1) {
    const wait = Math.max(POLL_INTERVAL_MS * 2 ** (attempt - 1), start2.kind === "reply" ? start2.retryAfterMs ?? 0 : 0);
    io.err(`[espresso-notify] ${start2.kind === "failure" ? `Could not reach the Espresso Notify API: ${describeFailure(start2.failure)}` : `The login service answered ${start2.status}`}. Trying again in ${Math.round(wait / 1e3)} s.
`);
    await io.sleep(wait);
    start2 = await postJson(io, `${endpoints.api}/api/cli-auth/sessions`, startBody, config);
  }
  if (start2.kind === "failure") {
    io.err(`[espresso-notify] There is no connection to the Espresso Notify API (${describeFailure(start2.failure)}), so the browser login cannot start. Give the public key yourself with \`--key <pk>\` or ${KEY_ENV}.
`);
    if (config.canAsk ?? (io.isTTY && !isCi(io.env.CI))) {
      const pasted = (await io.ask("Paste the public key of the project to go on without the login, or press Enter to stop: ")).trim();
      if (pasted) {
        const problem = keyProblem(pasted);
        if (problem) io.err(`[espresso-notify] ${problem}
`);
        else return { ok: true, result: { key: pasted, source: "prompt" } };
      }
    }
    return { ok: false, end: "start_failed", code: 2 };
  }
  if (start2.status !== 201 || !start2.body || typeof start2.body !== "object") {
    const code = codeOf3(start2.body);
    if (start2.status === 429 || start2.status === 503 || code === "busy" || code === "rate_limited") {
      io.err(`[espresso-notify] The login service is busy right now.${start2.retryAfterMs ? ` Try again in ${Math.ceil(start2.retryAfterMs / 1e3)} s.` : " Try again in a moment."}
`);
      return { ok: false, end: start2.status === 503 ? "busy" : "rate_limited", code: 2, retryAfterMs: start2.retryAfterMs ?? void 0 };
    }
    io.err(`[espresso-notify] The login could not be started (the server answered ${start2.status}).
`);
    return { ok: false, end: "start_failed", code: 2 };
  }
  const session = start2.body;
  if (typeof session.session_id !== "string" || !SESSION_ID.test(session.session_id) || typeof session.user_code !== "string" || session.user_code.length > 16) {
    io.err("[espresso-notify] The login service answered in a form the wizard does not understand.\n");
    return { ok: false, end: "unexpected", code: 2 };
  }
  state.session = { id: session.session_id, verifier, api: endpoints.api };
  const address = `${endpoints.panel}/cli-auth#s=${session.session_id}`;
  let opened = false;
  try {
    checkBrowserUrl(address, endpoints.panel);
    if (canOpenBrowser(io)) opened = await io.openBrowser(address, endpoints.panel);
  } catch {
    opened = false;
  }
  io.out(opened ? "Opened your browser to sign in and pick the project.\n" : "Open this address in a browser to sign in and pick the project:\n");
  io.out(`  ${address}
`);
  io.out(`Check that the page shows this code before you approve: ${session.user_code}
`);
  io.out("Waiting for the approval (up to 10 minutes)...\n");
  const outcome = await poll(io, endpoints, state, session.session_id, verifier, typeof session.interval === "number" ? session.interval * 1e3 : POLL_INTERVAL_MS, config);
  if (!outcome.ok && !state.interrupted) state.session = null;
  return outcome;
}
async function poll(io, endpoints, state, sessionId, verifier, serverInterval, config) {
  const began = io.now();
  let interval = Math.max(POLL_INTERVAL_MS, serverInterval);
  let failures = 0;
  let wait = interval;
  const waitOf = (base, retryAfter) => Math.min(Math.max(Math.min(base, MAX_INTERVAL_MS), retryAfter ?? 0), Math.max(0, POLL_BUDGET_MS - (io.now() - began)));
  for (; ; ) {
    await io.sleep(wait);
    if (state.interrupted) return { ok: false, end: "cancelled", code: 1 };
    if (io.now() - began >= POLL_BUDGET_MS) {
      io.err("[espresso-notify] The login was not approved in 10 minutes.\n");
      return { ok: false, end: "expired", code: 2 };
    }
    const reply = await postJson(io, `${endpoints.api}/api/cli-auth/token`, { session_id: sessionId, verifier }, config);
    if (state.interrupted) return { ok: false, end: "cancelled", code: 1 };
    if (reply.kind === "failure") {
      failures += 1;
      wait = waitOf(interval * 2 ** failures, null);
      io.err(`[espresso-notify] The login is still pending, but ${describeFailure(reply.failure)}. Trying again in ${Math.round(wait / 1e3)} s.
`);
      if (failures >= 5 && (config.canAsk ?? (io.isTTY && !isCi(io.env.CI)))) {
        const pasted = (await io.ask("Paste the public key of the project to go on without the login, or press Enter to keep waiting: ")).trim();
        if (pasted) {
          const problem = keyProblem(pasted);
          if (problem) io.err(`[espresso-notify] ${problem}
`);
          else return { ok: true, result: { key: pasted, source: "prompt" } };
        }
        failures = 0;
      }
      continue;
    }
    failures = 0;
    wait = interval;
    const code = codeOf3(reply.body);
    if (reply.status === 200) {
      const status = reply.body?.status;
      if (status === "pending") continue;
      if (status === "approved") {
        const approved = readApproved(reply.body);
        const problem = approved ? keyProblem(approved.key) : "no key";
        if (!approved || problem) {
          io.err("[espresso-notify] The server returned a key the wizard cannot use, so nothing was written. Use `--key` to give the public key yourself.\n");
          return { ok: false, end: "bad_key", code: 2 };
        }
        if (state.session) state.session.consumed = true;
        return { ok: true, result: { ...approved, source: "browser" } };
      }
      io.err("[espresso-notify] The login service answered in a form the wizard does not understand.\n");
      return { ok: false, end: "unexpected", code: 2 };
    }
    if (reply.status === 429) {
      if (code === "slow_down") interval = Math.min(MAX_INTERVAL_MS, interval + SLOW_DOWN_EXTRA_MS);
      wait = waitOf(interval, reply.retryAfterMs);
      continue;
    }
    if (reply.status >= 500) {
      failures += 1;
      wait = waitOf(interval * 2 ** failures, reply.retryAfterMs);
      io.err(`[espresso-notify] The login service had a problem (${reply.status}). Trying again in ${Math.round(wait / 1e3)} s.
`);
      continue;
    }
    switch (code) {
      case "session_denied":
        io.err("[espresso-notify] The access was denied in the browser. Nothing was changed.\n");
        return { ok: false, end: "denied", code: 1 };
      case "session_cancelled":
        io.err("[espresso-notify] The login was cancelled. Nothing was changed.\n");
        return { ok: false, end: "cancelled", code: 1 };
      case "session_expired":
        io.err("[espresso-notify] The login link expired before it was approved.\n");
        return { ok: false, end: "expired", code: 2 };
      case "session_used":
        io.err("[espresso-notify] This login was already used. Run the wizard again.\n");
        return { ok: false, end: "used", code: 2 };
      case "invalid_verifier":
        io.err("[espresso-notify] The server did not accept this terminal for the login. Run the wizard again.\n");
        return { ok: false, end: "invalid_verifier", code: 2 };
      default:
        io.err(`[espresso-notify] The login service answered with an error the wizard does not know (${reply.status}).
`);
        return { ok: false, end: "unexpected", code: 2 };
    }
  }
}

// src/login/cancel.ts
var CANCEL_DEADLINE_MS = 2e3;
async function cancelSession(io, state, deadlineMs = CANCEL_DEADLINE_MS) {
  const session = state.session;
  if (!session || session.consumed || state.cancelSent) return "skipped";
  state.cancelSent = true;
  const reply = await postJson(io, `${session.api}/api/cli-auth/cancel`, { session_id: session.id, verifier: session.verifier }, { timeoutMs: deadlineMs });
  return reply.kind === "reply" && reply.status === 200 ? "sent" : "failed";
}

// src/login/confirm-target.ts
var ANSI_CSI = /\u001b\[[0-?]*[ -/]*[@-~]/g;
var ANSI_OSC = /\u001b\][^\u0007\u001b]*(?:\u0007|\u001b\\)?/g;
var CONTROL2 = /[\u0000-\u001f\u007f-\u009f​-‏‪-‮⁦-⁩﻿]/g;
var MAX_NAME = 80;
function cleanName(value) {
  const text = typeof value === "string" ? value : "";
  const clean2 = text.replace(ANSI_OSC, "").replace(ANSI_CSI, "").replace(CONTROL2, " ").replace(/\s+/g, " ").trim();
  if (clean2 === "") return "(unnamed)";
  return clean2.length > MAX_NAME ? `${clean2.slice(0, MAX_NAME - 1)}…` : clean2;
}
var billingLink = (endpoints) => `${endpoints.panel}/organization/billing`;
function billingWarning(endpoints) {
  return [
    "Billing: the last payment of this organization failed. Your project keeps working, but creating projects or keys is blocked until it is paid.",
    `Update the payment here: ${billingLink(endpoints)}`
  ];
}
async function confirmTarget(io, options, endpoints, result, canAsk2) {
  if (result.source !== "browser") return { ok: true };
  io.out(`Signed in. This will connect: ${cleanName(result.organization)} · ${cleanName(result.project)}
`);
  if (result.billing === "past_due") for (const line2 of billingWarning(endpoints)) io.out(`${line2}
`);
  if (!canAsk2) return { ok: true };
  if (await io.confirm("Write the configuration for this project?", { defaultYes: true }) === "no") {
    io.err("[espresso-notify] Cancelled. Nothing was changed.\n");
    return { ok: false, code: 1 };
  }
  return { ok: true };
}

// src/login/regenerate.ts
var REPEAT_COMMAND = "npx @espresso-notify/wizard";
async function loginWithNewLinks(io, endpoints, state, config) {
  for (; ; ) {
    const outcome = await browserLogin(io, endpoints, state, config);
    if (outcome.ok || outcome.end !== "expired") return outcome;
    state.session = null;
    if (!config.canAsk) {
      io.err(`[espresso-notify] Run \`${REPEAT_COMMAND}\` again to get a new link.
`);
      return outcome;
    }
    const answer = (await io.ask("Generate a new link? (Y/n) ")).trim().toLowerCase();
    if (answer !== "" && answer !== "y" && answer !== "yes") return outcome;
  }
}

// src/login/key-source.ts
var KEY_ENV2 = "ESPRESSO_PUBLIC_KEY";
async function obtainKey(io, options, endpoints, state = { session: null }, config = {}) {
  if (options.dryRun) {
    io.out(`Dry run: no sign-in. The diffs use the sample key ${PLACEHOLDER_KEY}; the real key would come from the browser login.
`);
    return { ok: true, result: { key: PLACEHOLDER_KEY, source: "dry-run" } };
  }
  const fromEnv = io.env[KEY_ENV2];
  const envKey = fromEnv !== void 0 && fromEnv.trim() !== "" ? fromEnv.trim() : void 0;
  for (const [origin, value] of [[KEY_ENV2, envKey], ["`--key`", options.key]]) {
    if (value === void 0) continue;
    const problem = keyProblem(value);
    if (problem) return stop(io, 1, `${origin}: ${problem}`);
  }
  if (envKey !== void 0) {
    if (options.key !== void 0) io.out(`Both ${KEY_ENV2} and \`--key\` are set; using ${KEY_ENV2}.
`);
    return { ok: true, result: { key: envKey, source: "env" } };
  }
  if (options.key !== void 0) return { ok: true, result: { key: options.key, source: "flag" } };
  const interactive = io.isTTY && !isCi(io.env.CI) && !options.yes;
  if (options.skipConnect) {
    if (!interactive) return stop(io, 1, `\`--skip-connect\` needs the public key: pass \`--key <pk>\` or set ${KEY_ENV2}.`);
    const pasted = (await io.ask("Paste the public key of your project (pk_live_... or pk_test_...): ")).trim();
    const problem = keyProblem(pasted);
    if (problem) return stop(io, 1, problem);
    return { ok: true, result: { key: pasted, source: "prompt" } };
  }
  if (!io.isTTY || isCi(io.env.CI)) {
    return stop(io, 1, `There is no terminal to sign in with. Pass the public key with \`--key <pk>\` or set ${KEY_ENV2}.`);
  }
  const outcome = await loginWithNewLinks(io, endpoints, state, { ...config, canAsk: config.canAsk ?? interactive });
  return outcome.ok ? { ok: true, result: outcome.result } : { ok: false, code: outcome.code };
}

// src/js/config-file.ts
var CONFIG_FILE_BASE = "espresso-notify";
var FOLDER_NAMES = ["config", "configs"];
var differentKeyNote = (rel5) => `Check ${rel5}: it holds a public key other than the one you gave with --key or ESPRESSO_PUBLIC_KEY. The wizard did not change it.`;
function configBody(key) {
  return [
    "// The public key of your Espresso Notify project. It is public: it ships inside the app.",
    "// The secret key (sk_...) never goes into an app.",
    `export const ${KEY_NAME} = '${key}';`,
    ""
  ].join("\n");
}
function configContent(key, dirNew) {
  const body = configBody(key);
  return `${createdHeader("//", body, dirNew)}
${body}`;
}
var rel2 = (io, root, file) => io.path.relative(root, file).split(io.path.sep).join("/");
function existingFolder(io, root, underSrc) {
  const src = findFolder(listDir(io, root), "src");
  const zones = underSrc && src ? [io.path.join(root, src), root] : src ? [root, io.path.join(root, src)] : [root];
  for (const zone of zones) {
    const entries = listDir(io, zone);
    for (const name of FOLDER_NAMES) {
      const hit = findFolder(entries, name);
      if (hit) return io.path.join(zone, hit);
    }
  }
  return null;
}
function planConfigFile(io, root, input) {
  const src = findFolder(listDir(io, root), "src");
  const underSrc = Boolean(src && input.rootComponent && input.rootComponent.toLowerCase().startsWith(`${src.toLowerCase()}/`));
  const existing = existingFolder(io, root, underSrc);
  const folder = existing ?? io.path.join(underSrc && src ? io.path.join(root, src) : root, "config");
  const dirNew = existing === null;
  const typed = Boolean(findFile(listDir(io, root), ["tsconfig.json"]));
  const present = dirNew ? void 0 : findFile(listDir(io, folder), [`${CONFIG_FILE_BASE}.ts`, `${CONFIG_FILE_BASE}.js`]);
  const name = present ?? `${CONFIG_FILE_BASE}.${typed ? "ts" : "js"}`;
  const file = io.path.join(folder, name);
  const base = { file, rel: rel2(io, root, file), dirNew };
  if (!present) {
    const text2 = configContent(input.key, dirNew);
    return { ...base, create: true, result: { kind: "edit", splices: [{ start: 0, end: 0, text: text2, why: "create the file that holds the public key" }] } };
  }
  let text;
  try {
    text = io.fs.readFileSync(file).toString("utf8");
  } catch {
    return { ...base, create: false, result: manual2(base.rel, file, input.key, "could not be read") };
  }
  return existingKeyFile(base, text, input, (reason) => manual2(base.rel, file, input.key, reason));
}
function existingKeyFile(base, text, input, manualFor) {
  const literal = new RegExp(`^(export const ${KEY_NAME} = )(['"])(pk_[A-Za-z0-9_.-]+)\\2(;?)[ \\t]*\\r?$`, "m").exec(text);
  if (literal && (literal[3] === input.key || input.probe)) {
    const differs = Boolean(input.probe && input.givenKey && literal[3] !== input.givenKey);
    return { ...base, create: false, result: { kind: "already", why: `${base.rel} already holds the key of this project.` }, ...differs ? { differs } : {} };
  }
  let header = null;
  try {
    header = parseCreatedHeader(text);
  } catch (error) {
    if (!(error instanceof MarkError)) throw error;
  }
  if (!literal || !header || !header.intact || literal.index < header.end) {
    return { ...base, create: false, result: manualFor("is not a file the wizard wrote, or it was edited") };
  }
  const keyAt = literal.index + literal[1].length + 1;
  const afterBody = text.slice(header.end);
  const oldKeyAt = keyAt - header.end;
  const newBody = afterBody.slice(0, oldKeyAt) + input.key + afterBody.slice(oldKeyAt + literal[3].length);
  const shaAt = text.indexOf(`sha:${header.sha}`, header.start) + 4;
  return {
    ...base,
    create: false,
    result: {
      kind: "edit",
      splices: [
        { start: byteOffset(text, shaAt), end: byteOffset(text, shaAt + 12), text: markHash(newBody), why: "update the hash of the header" },
        { start: byteOffset(text, keyAt), end: byteOffset(text, keyAt + literal[3].length), text: input.key, why: "use the key of this project" }
      ]
    }
  };
}
function manual2(relative3, file, key, reason) {
  return {
    kind: "manual",
    why: `${relative3} ${reason}, so the wizard did not change it. Make it hold the public key of the project, for example:`,
    snippet: configBody(key).trimEnd(),
    file
  };
}

// src/js/hook-snippet.ts
function hookSnippet(key) {
  return [
    "import { usePushNotifications } from '@espresso-notify/react-native/hooks'",
    "",
    "export function PushSetup() {",
    "  const { userId } = useAuth() // your own auth context",
    "",
    "  usePushNotifications({",
    `    projectId: '${key}', // the public key of your project`,
    "    externalId: userId, // null while nobody is logged in",
    "  })",
    "",
    "  return null",
    "}"
  ].join("\n");
}

// src/js/index-background-handler.ts
var NOTIFY_KIT = "react-native-notify-kit";
var IMPORT_TAG = "bg-handler-import";
var CALL_TAG = "bg-handler";
var LOCAL = "notifyKit";
var COMMENT = "// Must run before AppRegistry.registerComponent: it handles the notifications that reach the app in the background.";
var importLine = (style, local) => `import ${local} from ${style.quote}${NOTIFY_KIT}${style.quote}${style.semi}`;
var callLine = (style, local, indent = "") => `${indent}${local}.onBackgroundEvent(async () => {})${style.semi}`;
function snippetFor2(style, local = LOCAL) {
  return [importLine(style, local), "", COMMENT, callLine(style, local), "AppRegistry.registerComponent(...)"].join("\n");
}
var manualAt = (rel5, file, why, style, local = LOCAL) => ({
  kind: "manual",
  why: `${rel5}: ${why}. Add the import after your last import and the call right before \`AppRegistry.registerComponent\`.`,
  snippet: snippetFor2(style, local),
  file
});
function planBackgroundInText(source) {
  const { file, rel: rel5, text, ast } = source;
  const program = ast.program;
  const style = styleOf(text, program);
  const marks = findBlocks(text, "//");
  const hasMark = (tag) => marks.blocks.some((b) => b.tag === tag) || marks.malformed.some((p) => p.tag === tag);
  const inBlock = (node) => marks.blocks.some((b) => (node.start ?? 0) >= b.start && (node.end ?? 0) <= b.end);
  if (!hasMark(CALL_TAG)) {
    const handlers2 = calls(program, (callee) => callee.type === "MemberExpression" && calleeName(callee) === "onBackgroundEvent").filter((c) => !inBlock(c));
    if (handlers2.length > 0) return { kind: "already", why: `${rel5} already registers a background handler.` };
  }
  const registrations = calls(program, (callee) => callee.type === "MemberExpression" && calleeName(callee) === "registerComponent");
  if (registrations.length !== 1) {
    return manualAt(rel5, file, registrations.length === 0 ? "there is no AppRegistry.registerComponent call" : "AppRegistry.registerComponent is called more than once", style);
  }
  const statement = program.body.find((node) => node.type === "ExpressionStatement" && (node.start ?? 0) <= (registrations[0].start ?? 0) && (node.end ?? 0) >= (registrations[0].end ?? 0));
  if (!statement) return manualAt(rel5, file, "AppRegistry.registerComponent is not a statement at the top level of the file", style);
  const statementStart = statement.start ?? 0;
  const lineBegin = text.lastIndexOf("\n", statementStart - 1) + 1;
  if (!/^[ \t]*$/.test(text.slice(lineBegin, statementStart))) return manualAt(rel5, file, "AppRegistry.registerComponent shares its line with other code", style);
  const scope = scopeOf(program);
  const existing = [...scope.imports.entries()].find(([, binding]) => binding.source === NOTIFY_KIT && binding.imported === "default");
  let local = existing ? existing[0] : LOCAL;
  if (!existing && (scope.imports.has(LOCAL) || scope.declared.has(LOCAL))) {
    local = "espressoNotifyKit";
    if (scope.imports.has(local) || scope.declared.has(local)) return manualAt(rel5, file, `the names ${LOCAL} and ${local} are taken in this file`, style);
  }
  const needImport = !existing && !hasMark(IMPORT_TAG);
  const needCall = !hasMark(CALL_TAG);
  const indent = lineIndent(text, statementStart);
  const results = [];
  if (needImport) {
    const anchor = importAnchor(text, program);
    if (isUnsafe(anchor)) return manualAt(rel5, file, anchor.why, style, local);
    const spec = { file: rel5, tag: IMPORT_TAG, comment: "//", anchor, body: importLine(style, local) };
    results.push(mergeBlock(text, spec));
  }
  if (needCall) {
    const spec = { file: rel5, tag: CALL_TAG, comment: "//", anchor: lineBegin, body: `${indent}${COMMENT}
${callLine(style, local, indent)}`, indent };
    results.push(mergeBlock(text, spec));
  }
  const manual13 = results.find((r) => r.kind === "manual");
  if (manual13) return manual13;
  const splices = [];
  for (const r of results) if (r.kind === "edit") splices.push(...r.splices);
  return splices.length > 0 ? { kind: "edit", splices } : { kind: "already", why: `The background handler is already registered in ${rel5}.` };
}
function planIndexBackground(io, root) {
  const style = { quote: "'", semi: ";" };
  const entry = entryFile(io, root);
  const fallback = (why, rel6 = "index.js") => ({ file: null, rel: rel6, result: manualAt(rel6, rel6, why, style) });
  if (!entry) return fallback("the entry file was not found");
  const rel5 = io.path.relative(root, entry).split(io.path.sep).join("/");
  const source = load(io, root, entry);
  if (isUnsafe(source)) return { file: entry, rel: rel5, result: manualAt(rel5, entry, source.why, style) };
  void listDir;
  return { file: entry, rel: rel5, result: planBackgroundInText(source) };
}

// src/bare/versions.ts
var GOOGLE_SERVICES_VERSION = "4.5.0";
var SDK_PACKAGE = "@espresso-notify/react-native";
var FIREBASE_APP = "@react-native-firebase/app";
var FIREBASE_MESSAGING = "@react-native-firebase/messaging";
var NOTIFY_KIT2 = "react-native-notify-kit";
var BARE_PACKAGES = [SDK_PACKAGE, FIREBASE_APP, FIREBASE_MESSAGING, NOTIFY_KIT2];
var MIN_REACT_NATIVE_MINOR = 79;
var FIREBASE_RULES = [
  { minRN: 80, major: 26 },
  { minRN: 79, major: 25 }
];
function firebaseMajorFor(reactNative2) {
  const minor = reactNative2.major > 0 ? Number.POSITIVE_INFINITY : reactNative2.minor;
  const rule = FIREBASE_RULES.find((entry) => minor >= entry.minRN);
  return rule ? rule.major : null;
}

// src/bare/install.ts
var LEAD = { npm: ["install", "--"], yarn: ["add"], pnpm: ["add"], bun: ["add"] };
function workspaceRootFlag(io, root, manager) {
  const fsio = io;
  if (!isMonorepoRoot(fsio, root)) return [];
  if (manager === "pnpm") return readText(fsio, io.path.join(root, "pnpm-workspace.yaml")) !== null ? ["-w"] : [];
  if (manager === "yarn") {
    const lock = readText(fsio, io.path.join(root, "yarn.lock"));
    return lock !== null && /^# yarn lockfile v1/m.test(lock) ? ["-W"] : [];
  }
  return [];
}
function declaredMajor(io, root, name, range2) {
  const installed = installedVersion(io, root, name);
  if (installed) return { major: installed.major, version: installed.version };
  const major = majorFromRange(range2);
  return major === null ? null : { major, version: range2.trim() };
}
var printable = (text) => text.replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g, "?");
function planBareInstall(input) {
  const { io, root, manager, reactNative: reactNative2, deps } = input;
  const firebaseMajor = firebaseMajorFor(reactNative2);
  if (firebaseMajor === null) {
    return { unsupported: `This project is on React Native ${printable(reactNative2.version)}. The SDK needs React Native 0.${MIN_REACT_NATIVE_MINOR} or newer. Upgrade first (https://reactnative.dev/docs/upgrading), then run the wizard again.` };
  }
  const manual13 = [];
  const checks = [];
  const found = [FIREBASE_APP, FIREBASE_MESSAGING].map((name) => ({ name, declared: deps[name] ? declaredMajor(io, root, name, deps[name]) : null, listed: Boolean(deps[name]) }));
  const majors = new Set(found.map((entry) => entry.listed ? entry.declared?.major : firebaseMajor).filter((m) => m !== void 0));
  const mismatch = majors.size > 1;
  for (const entry of found) {
    if (entry.listed && entry.declared && entry.declared.major !== firebaseMajor && !mismatch) {
      checks.push(`${entry.name} is on ${printable(entry.declared.version)}, and React Native ${printable(reactNative2.version)} works with major ${firebaseMajor}. The wizard does not change it.`);
    }
  }
  const skipFirebase = mismatch;
  const install = BARE_PACKAGES.filter((name) => !deps[name] && !(skipFirebase && (name === FIREBASE_APP || name === FIREBASE_MESSAGING)));
  const specs = install.map((name) => packageSpec(name === FIREBASE_APP || name === FIREBASE_MESSAGING ? `${name}@${firebaseMajor}` : name));
  const flags = workspaceRootFlag(io, root, manager);
  const args = [...LEAD[manager], ...flags, ...specs];
  if (skipFirebase) {
    const align = [...LEAD[manager], ...flags, `${FIREBASE_APP}@${firebaseMajor}`, `${FIREBASE_MESSAGING}@${firebaseMajor}`];
    const said = found.map((entry) => `${entry.name} ${entry.listed ? `is on ${printable(entry.declared?.version ?? deps[entry.name])}` : "is not installed"}`).join(" and ");
    manual13.push({
      id: "firebase-majors",
      label: "React Native Firebase",
      line: `${said}, and they must be on the same major (${firebaseMajor} for React Native ${printable(reactNative2.version)}). The wizard did not change them. Run: ${manager} ${align.join(" ")}`
    });
  }
  return { firebaseMajor, install: [...install], specs, tool: manager, args, command: specs.length > 0 ? `${manager} ${args.join(" ")}` : null, manual: manual13, checks };
}
function bareInstallStep(io, root, plan) {
  if (plan.command === null) return null;
  const command = plan.command;
  return {
    id: "bare-install",
    command,
    preview: [],
    run: async () => {
      io.out(`      Running: ${command}
`);
      const result = await runChild(io, plan.tool, plan.args, root);
      if (result.code === 0 && !result.startError) return { late: [], manual: [], checks: [] };
      reportChildFailure(io, `\`${command}\``, result);
      const message = `[espresso-notify] The install did not finish. Run it yourself from the project folder, then run the wizard again:
  ${command}`;
      io.err(`${message}
`);
      return { stop: message, late: [], manual: [], checks: [] };
    }
  };
}

// src/bare/ios/pbxproj/scanner.ts
var PbxprojError = class extends Error {
  constructor(code, message, offset) {
    super(message);
    this.code = code;
    this.offset = offset;
    this.name = "PbxprojError";
  }
};
var MAX_DEPTH = 64;
var PUNCT = /* @__PURE__ */ new Set(["{", "}", "(", ")", "=", ";", ","]);
var isSpace = (c) => c === " " || c === "	" || c === "\n" || c === "\r" || c === "\uFEFF";
function tokenize(text) {
  const tokens = [];
  let at = 0;
  while (at < text.length) {
    const c = text[at];
    const start2 = at;
    if (isSpace(c)) {
      while (at < text.length && isSpace(text[at])) at += 1;
      tokens.push({ kind: "space", start: start2, end: at });
    } else if (c === "/" && text[at + 1] === "*") {
      const close2 = text.indexOf("*/", at + 2);
      if (close2 < 0) throw new PbxprojError("Truncated", "A comment is never closed.", start2);
      at = close2 + 2;
      tokens.push({ kind: "comment", start: start2, end: at });
    } else if (c === "/" && text[at + 1] === "/") {
      while (at < text.length && text[at] !== "\n") at += 1;
      tokens.push({ kind: "comment", start: start2, end: at });
    } else if (c === '"') {
      at += 1;
      for (; ; ) {
        if (at >= text.length) throw new PbxprojError("Truncated", "A quoted string is never closed.", start2);
        if (text[at] === "\\") at += 2;
        else if (text[at] === '"') break;
        else at += 1;
      }
      at += 1;
      tokens.push({ kind: "quoted", start: start2, end: at });
    } else if (c === "<") {
      const close2 = text.indexOf(">", at + 1);
      if (close2 < 0) throw new PbxprojError("Truncated", "A data value is never closed.", start2);
      at = close2 + 1;
      tokens.push({ kind: "data", start: start2, end: at });
    } else if (PUNCT.has(c)) {
      at += 1;
      tokens.push({ kind: "punct", start: start2, end: at });
    } else {
      while (at < text.length) {
        const d = text[at];
        if (isSpace(d) || PUNCT.has(d) || d === '"' || d === "<" || d === "/" && (text[at + 1] === "*" || text[at + 1] === "/")) break;
        at += 1;
      }
      if (at === start2) throw new PbxprojError("Garbage", `Unexpected character at ${start2}.`, start2);
      tokens.push({ kind: "string", start: start2, end: at });
    }
  }
  return tokens;
}
var unquote = (raw) => raw.slice(1, -1).replace(/\\(.)/gs, (_, c) => c === "n" ? "\n" : c === "t" ? "	" : c === "r" ? "\r" : c);
function parseTree(text) {
  const tokens = tokenize(text).filter((token) => token.kind !== "space" && token.kind !== "comment");
  if (tokens.length === 0) throw new PbxprojError("Empty", "The file has nothing in it.", 0);
  let next = 0;
  const peek = () => tokens[next];
  const fail2 = (code, why) => {
    throw new PbxprojError(code, why, tokens[next]?.start ?? text.length);
  };
  const take = () => {
    const token = tokens[next];
    if (!token) return fail2("Truncated", "The file ends inside a value.");
    next += 1;
    return token;
  };
  const isPunct = (token, char) => token?.kind === "punct" && text[token.start] === char;
  const expect = (char) => {
    const token = take();
    if (!isPunct(token, char)) {
      next -= 1;
      return fail2("Garbage", `Expected "${char}" at ${token.start}.`);
    }
    return token;
  };
  const key = (token) => {
    if (token.kind !== "string" && token.kind !== "quoted") {
      next -= 1;
      return fail2("Garbage", `Expected a name at ${token.start}.`);
    }
    return { kind: "string", start: token.start, end: token.end, value: token.kind === "quoted" ? unquote(text.slice(token.start, token.end)) : text.slice(token.start, token.end), quoted: token.kind === "quoted" };
  };
  const value = (depth) => {
    if (depth > MAX_DEPTH) return fail2("TooDeep", "Dictionaries and lists nest too deep.");
    const token = take();
    if (isPunct(token, "{")) {
      const entries = [];
      for (; ; ) {
        const head = peek();
        if (!head) return fail2("Truncated", "The file ends inside a dictionary.");
        if (isPunct(head, "}")) break;
        const name = key(take());
        expect("=");
        const entryValue = value(depth + 1);
        const semicolon = expect(";");
        entries.push({ key: name.value, keyStart: name.start, keyEnd: name.end, start: name.start, end: semicolon.end, value: entryValue });
      }
      const close2 = take();
      return { kind: "dict", start: token.start, end: close2.end, entries };
    }
    if (isPunct(token, "(")) {
      const items = [];
      for (; ; ) {
        const head = peek();
        if (!head) return fail2("Truncated", "The file ends inside a list.");
        if (isPunct(head, ")")) break;
        const itemValue = value(depth + 1);
        let end = itemValue.end;
        if (isPunct(peek(), ",")) end = take().end;
        else if (!isPunct(peek(), ")")) return fail2("Garbage", `Expected "," or ")" at ${peek()?.start ?? text.length}.`);
        items.push({ start: itemValue.start, end, value: itemValue });
      }
      const close2 = take();
      return { kind: "list", start: token.start, end: close2.end, items };
    }
    if (token.kind === "string" || token.kind === "quoted") return key(token);
    if (token.kind === "data") return { kind: "string", start: token.start, end: token.end, value: text.slice(token.start, token.end), quoted: false };
    next -= 1;
    return fail2("Garbage", `Unexpected "${text.slice(token.start, token.end)}" at ${token.start}.`);
  };
  if (!isPunct(peek(), "{")) return fail2("Garbage", 'A project starts with "{".');
  const root = value(0);
  if (next < tokens.length) return fail2("Garbage", `There is text after the end of the project, at ${tokens[next].start}.`);
  return root;
}
var entryOf = (dict, name) => dict.entries.find((entry) => entry.key === name);
var stringOf = (node) => node?.kind === "string" ? node.value : void 0;
var stringsOf = (node) => node?.kind === "list" ? node.items.flatMap((item) => item.value.kind === "string" ? [item.value.value] : []) : [];
function scan(text) {
  const root = parseTree(text);
  const objects = entryOf(root, "objects")?.value;
  if (objects?.kind !== "dict") throw new PbxprojError("NoObjects", 'The project has no "objects" dictionary.', 0);
  const byId = /* @__PURE__ */ new Map();
  for (const entry of objects.entries) {
    if (entry.value.kind !== "dict") continue;
    const isa = stringOf(entryOf(entry.value, "isa")?.value);
    if (isa !== void 0) byId.set(entry.key, { id: entry.key, isa, entry, dict: entry.value });
  }
  return { text, root, objects, byId, rootObject: stringOf(entryOf(root, "rootObject")?.value) };
}
var objectsOf = (project, isa) => [...project.byId.values()].filter((object) => object.isa === isa);

// src/bare/ios/pbxproj/edits.ts
var lineStart = (text, at) => text.lastIndexOf("\n", at - 1) + 1;
function lineEndAfter(text, at) {
  const newline = text.indexOf("\n", at);
  return newline < 0 ? text.length : newline + 1;
}
var indentOf = (text, at) => /^[ \t]*/.exec(text.slice(lineStart(text, at)))[0];
function ownsLines(text, start2, end) {
  return /^[ \t]*$/.test(text.slice(lineStart(text, start2), start2)) && /^[ \t]*\r?\n?$/.test(text.slice(end, lineEndAfter(text, end)));
}
function quote(value) {
  return /^[A-Za-z0-9_./]+$/.test(value) ? value : `"${value.replace(/[\\"]/g, "\\$&").replace(/\n/g, "\\n")}"`;
}
function insertObject(project, isa, id, comment, body, why) {
  const { text } = project;
  const same = objectsOf(project, isa);
  if (same.length === 0 || same.some((object) => !ownsLines(text, object.entry.start, object.entry.end))) return null;
  const next = same.find((object) => object.id > id);
  const anchor = next ?? same[same.length - 1];
  const at = next ? lineStart(text, next.entry.start) : lineEndAfter(text, anchor.entry.end);
  const line2 = `${indentOf(text, anchor.entry.start)}${id} /* ${comment} */ = ${body};`;
  return safely(() => insertionAt(text, at, line2, why));
}
function insertListItem(project, object, name, id, comment, why) {
  const { text } = project;
  const list = entryOf(object.dict, name)?.value;
  if (list?.kind !== "list") return null;
  const last = list.items[list.items.length - 1];
  if (last) {
    if (text[last.end - 1] !== "," || !ownsLines(text, last.start, last.end)) return null;
    const line2 = `${indentOf(text, last.start)}${id} /* ${comment} */,`;
    return safely(() => insertionAt(text, lineEndAfter(text, last.end), line2, why));
  }
  const close2 = list.end - 1;
  if (!/^[ \t]*$/.test(text.slice(lineStart(text, close2), close2))) return null;
  return safely(() => insertionAt(text, lineStart(text, close2), `${indentOf(text, close2)}	${id} /* ${comment} */,`, why));
}
function insertSetting(project, configuration, key, value, why) {
  const { text } = project;
  const settings = entryOf(configuration.dict, "buildSettings")?.value;
  if (settings?.kind !== "dict") return null;
  if (settings.entries.some((entry) => !ownsLines(text, entry.start, entry.end))) return null;
  const next = settings.entries.find((entry) => entry.key > key);
  const last = settings.entries[settings.entries.length - 1];
  const line2 = (indent) => `${indent}${key} = ${quote(value)};`;
  if (next) return safely(() => insertionAt(text, lineStart(text, next.start), line2(indentOf(text, next.start)), why));
  if (last) return safely(() => insertionAt(text, lineEndAfter(text, last.end), line2(indentOf(text, last.start)), why));
  const close2 = settings.end - 1;
  if (!/^[ \t]*$/.test(text.slice(lineStart(text, close2), close2))) return null;
  return safely(() => insertionAt(text, lineStart(text, close2), line2(`${indentOf(text, close2)}	`), why));
}
function safely(make) {
  try {
    return make();
  } catch {
    return null;
  }
}
function findAppTarget(project, appName) {
  const apps = objectsOf(project, "PBXNativeTarget").filter((target) => stringOf(entryOf(target.dict, "productType")?.value) === "com.apple.product-type.application");
  const named = apps.filter((target) => stringOf(entryOf(target.dict, "name")?.value) === appName);
  if (named.length === 1) return named[0];
  return named.length === 0 && apps.length === 1 ? apps[0] : null;
}
function configurationsOf(project, owner) {
  const list = project.byId.get(stringOf(entryOf(owner.dict, "buildConfigurationList")?.value) ?? "");
  if (list?.isa !== "XCConfigurationList") return [];
  return stringsOf(entryOf(list.dict, "buildConfigurations")?.value).flatMap((id) => {
    const configuration = project.byId.get(id);
    return configuration?.isa === "XCBuildConfiguration" ? [configuration] : [];
  });
}
var settingsOf = (configuration) => {
  const value = entryOf(configuration.dict, "buildSettings")?.value;
  return value?.kind === "dict" ? value : null;
};
var childrenOf = (group) => {
  const value = entryOf(group.dict, "children")?.value;
  return value?.kind === "list" ? value : null;
};
function parentsOf(project) {
  const parents = /* @__PURE__ */ new Map();
  for (const object of project.byId.values()) {
    if (object.isa !== "PBXGroup" && object.isa !== "PBXVariantGroup") continue;
    for (const id of stringsOf(entryOf(object.dict, "children")?.value)) parents.set(id, object);
  }
  return parents;
}
function fullPathOf(project, parents, id, depth = 0) {
  const object = project.byId.get(id);
  if (!object || depth > 32) return void 0;
  const own = stringOf(entryOf(object.dict, "path")?.value);
  const tree = stringOf(entryOf(object.dict, "sourceTree")?.value);
  if (tree === "SOURCE_ROOT") return own;
  if (tree !== void 0 && tree !== "<group>") return void 0;
  const parent = parents.get(id);
  const above = parent ? fullPathOf(project, parents, parent.id, depth + 1) : "";
  if (above === void 0) return void 0;
  return own ? above ? `${above}/${own}` : own : above;
}
var projectRelative = (value) => value.replace(/^\$\((?:SRCROOT|PROJECT_DIR)\)\//, "");
function findAppGroup(project, configurations, appName) {
  const infoPath = configurations.map((configuration) => {
    const settings = settingsOf(configuration);
    const value = settings ? stringOf(entryOf(settings, "INFOPLIST_FILE")?.value) : void 0;
    return value ? projectRelative(value) : void 0;
  }).find((value) => value);
  const folder = infoPath && infoPath.includes("/") ? infoPath.slice(0, infoPath.lastIndexOf("/")) : appName;
  const parents = parentsOf(project);
  if (infoPath) {
    const groups = /* @__PURE__ */ new Set();
    for (const ref of objectsOf(project, "PBXFileReference")) {
      const parent = parents.get(ref.id);
      if (parent && fullPathOf(project, parents, ref.id) === infoPath) groups.add(parent);
    }
    if (groups.size === 1) return { group: [...groups][0], folder };
  }
  const named = objectsOf(project, "PBXGroup").filter((group) => {
    const path = stringOf(entryOf(group.dict, "path")?.value);
    return path === folder || path === appName || path === void 0 && stringOf(entryOf(group.dict, "name")?.value) === appName;
  });
  return named.length === 1 ? { group: named[0], folder } : null;
}

// src/bare/ios/pbxproj/ids.ts
var import_node_crypto5 = require("node:crypto");
var ESPRESSO_ID_PREFIX = "C0FFEE01";
var ID = /^[0-9A-F]{24}$/;
function objectId(isa, path) {
  return ESPRESSO_ID_PREFIX + (0, import_node_crypto5.createHash)("sha1").update(`${isa}:${path}`, "utf8").digest("hex").slice(0, 16).toUpperCase();
}
var hasPrefix = (id) => id.startsWith(ESPRESSO_ID_PREFIX) && ID.test(id);

// src/bare/ios/pbxproj/entitlements-edit.ts
var ENTITLEMENTS_SETTING = "CODE_SIGN_ENTITLEMENTS";
var ENTITLEMENTS_TYPE = "text.plist.entitlements";
var fileReferenceBody = (type, name, path, groupHasPath) => groupHasPath ? `{isa = PBXFileReference; lastKnownFileType = ${type}; path = ${quote(name)}; sourceTree = "<group>"; }` : `{isa = PBXFileReference; lastKnownFileType = ${type}; name = ${quote(name)}; path = ${quote(path)}; sourceTree = "<group>"; }`;
var entitlementsSnippet = (appName) => `In Xcode: select the "${appName}" target, open Signing & Capabilities, add Push Notifications. Or set ${ENTITLEMENTS_SETTING} = ${appName}/${appName}.entitlements; in both build configurations of the target.`;
var manual3 = (file, appName, why) => ({ kind: "manual", why: `${file}: ${why}`, snippet: entitlementsSnippet(appName), file });
function planEntitlementsLink(text, appName, file) {
  let project;
  try {
    project = scan(text);
  } catch (error) {
    if (error instanceof PbxprojError) return manual3(file, appName, `the wizard could not read it as an Xcode project (${error.message})`);
    throw error;
  }
  const target = findAppTarget(project, appName);
  if (!target) return manual3(file, appName, `it has no single application target to put the capability on (looked for "${appName}")`);
  const configurations = configurationsOf(project, target);
  if (configurations.length === 0 || configurations.some((configuration) => !settingsOf(configuration))) {
    return manual3(file, appName, `the target "${appName}" has no list of build configurations the wizard recognizes`);
  }
  const found = findAppGroup(project, configurations, appName);
  if (!found || !childrenOf(found.group)) return manual3(file, appName, `it has no group for the files of "${appName}" the wizard recognizes`);
  const { group, folder } = found;
  const groupPath = stringOf(entryOf(group.dict, "path")?.value);
  const groupFull = fullPathOf(project, parentsOf(project), group.id);
  if (groupFull === void 0) return manual3(file, appName, `the group of "${appName}" does not start in the folder of the project`);
  const name = `${appName}.entitlements`;
  const entitlements = `${groupFull || folder}/${name}`;
  const refId = objectId("PBXFileReference", entitlements);
  const current = configurations.map((configuration) => stringOf(entryOf(settingsOf(configuration), ENTITLEMENTS_SETTING)?.value));
  const other = current.find((value) => value !== void 0 && value !== entitlements);
  if (other !== void 0) {
    return { kind: "already", why: `The target "${appName}" already uses ${other} for its entitlements.`, entitlements: other, existing: true };
  }
  if (current.every((value) => value === entitlements) && !project.byId.has(refId)) {
    return { kind: "already", why: `Every build configuration of "${appName}" already points at ${entitlements}.`, entitlements, existing: true };
  }
  const splices = [];
  const add = (splice) => {
    if (splice) splices.push(splice);
    return splice !== null;
  };
  if (!project.byId.has(refId)) {
    if (!add(insertObject(project, "PBXFileReference", refId, name, fileReferenceBody(ENTITLEMENTS_TYPE, name, entitlements, groupPath !== void 0), "add the entitlements file to the project"))) {
      return manual3(file, appName, "the file references are not laid out one to a line, so the wizard did not insert one");
    }
  }
  if (!stringsOf(entryOf(group.dict, "children")?.value).includes(refId)) {
    if (!add(insertListItem(project, group, "children", refId, name, `put the entitlements file in the group of "${appName}"`))) {
      return manual3(file, appName, `the group of "${appName}" is not laid out the way Xcode writes it, so the wizard did not add a file to it`);
    }
  }
  for (const [at, configuration] of configurations.entries()) {
    if (current[at] === entitlements) continue;
    const label = stringOf(entryOf(configuration.dict, "name")?.value) ?? "a configuration";
    if (!add(insertSetting(project, configuration, ENTITLEMENTS_SETTING, entitlements, `point ${label} at the entitlements file`))) {
      return manual3(file, appName, `the settings of the configuration "${label}" are not laid out the way Xcode writes them`);
    }
  }
  if (splices.length === 0) return { kind: "already", why: `${file} already links ${entitlements} to the target "${appName}".`, entitlements, existing: false };
  return { kind: "edit", splices, entitlements, existing: false };
}

// src/bare/ios/pbxproj/undo.ts
var FILE_TYPES = /* @__PURE__ */ new Set(["text.plist.entitlements", "text.plist.xml"]);
var sameKeys = (object, keys) => object.dict.entries.length === keys.length && keys.every((key) => entryOf(object.dict, key));
function refIsIntact(project, parents, ref) {
  const full = fullPathOf(project, parents, ref.id);
  const own = stringOf(entryOf(ref.dict, "path")?.value);
  const named = entryOf(ref.dict, "name");
  const shape = named ? sameKeys(ref, ["isa", "lastKnownFileType", "name", "path", "sourceTree"]) && stringOf(named.value) === own?.split("/").pop() : sameKeys(ref, ["isa", "lastKnownFileType", "path", "sourceTree"]);
  return ref.isa === "PBXFileReference" && shape && FILE_TYPES.has(stringOf(entryOf(ref.dict, "lastKnownFileType")?.value) ?? "") && stringOf(entryOf(ref.dict, "sourceTree")?.value) === "<group>" && full !== void 0 && ref.id === objectId("PBXFileReference", full);
}
function buildFileIsIntact(project, parents, build) {
  const ref = project.byId.get(stringOf(entryOf(build.dict, "fileRef")?.value) ?? "");
  const full = ref ? fullPathOf(project, parents, ref.id) : void 0;
  return build.isa === "PBXBuildFile" && sameKeys(build, ["isa", "fileRef"]) && full !== void 0 && build.id === objectId("PBXBuildFile", full);
}
function wholeLines(text, start2, end, why) {
  if (!ownsLines(text, start2, end)) return null;
  return { start: byteOffset(text, lineStart(text, start2)), end: byteOffset(text, lineEndAfter(text, end)), text: "", why };
}
function unitsOf(project) {
  const { text } = project;
  const parents = parentsOf(project);
  const prefixed = [...project.byId.values()].filter((object) => hasPrefix(object.id));
  const units = [];
  const taken = /* @__PURE__ */ new Set();
  const stuck = (what) => ({ units: [], stuck: what });
  const itemsNaming = (ids) => {
    const found = [];
    for (const object of project.byId.values()) {
      for (const entry of object.dict.entries) {
        if (entry.value.kind !== "list") continue;
        for (const item of entry.value.items) if (item.value.kind === "string" && ids.has(item.value.value)) found.push({ start: item.start, end: item.end });
      }
    }
    return found;
  };
  for (const ref of prefixed.filter((object) => object.isa === "PBXFileReference")) {
    const builds = prefixed.filter((object) => object.isa === "PBXBuildFile" && stringOf(entryOf(object.dict, "fileRef")?.value) === ref.id);
    const ids = /* @__PURE__ */ new Set([ref.id, ...builds.map((build) => build.id)]);
    const full = fullPathOf(project, parents, ref.id);
    const own = stringOf(entryOf(ref.dict, "path")?.value);
    const lines = [];
    const ranges = [...[ref, ...builds].map((object) => object.entry), ...itemsNaming(ids)];
    if (stringOf(entryOf(ref.dict, "lastKnownFileType")?.value) === "text.plist.entitlements") {
      for (const owner of objectsOf(project, "PBXNativeTarget")) {
        for (const configuration of configurationsOf(project, owner)) {
          const settings = settingsOf(configuration);
          const setting2 = settings ? entryOf(settings, ENTITLEMENTS_SETTING) : void 0;
          const value = setting2 ? stringOf(setting2.value) : void 0;
          if (setting2 && value !== void 0 && (value === full || value === own)) ranges.push({ start: setting2.start, end: setting2.end });
        }
      }
    }
    for (const range2 of ranges) {
      const removal = wholeLines(text, range2.start, range2.end, "remove what the wizard added to the Xcode project");
      if (!removal) return stuck(`an entry of ${ref.id} shares its line with other text`);
      lines.push(removal);
    }
    for (const id of ids) taken.add(id);
    units.push({ label: own ?? ref.id, ids: [...ids], intact: refIsIntact(project, parents, ref) && builds.every((build) => buildFileIsIntact(project, parents, build)), splices: lines });
  }
  for (const object of prefixed.filter((candidate) => !taken.has(candidate.id))) {
    const removal = wholeLines(text, object.entry.start, object.entry.end, "remove what the wizard added to the Xcode project");
    if (!removal) return stuck(`the entry ${object.id} shares its line with other text`);
    const listed = itemsNaming(/* @__PURE__ */ new Set([object.id])).map((range2) => wholeLines(text, range2.start, range2.end, "remove what the wizard added to the Xcode project"));
    if (listed.some((splice) => splice === null)) return stuck(`an item that names ${object.id} shares its line with other text`);
    units.push({ label: object.id, ids: [object.id], intact: false, splices: [removal, ...listed] });
  }
  return { units, stuck: null };
}
function undoItemFor(text, file, rel5) {
  if (!text.includes(ESPRESSO_ID_PREFIX)) return null;
  const item = { file, rel: rel5, auto: [], asks: [], manual: [], check: "none", tags: [] };
  let project;
  try {
    project = scan(text);
  } catch (error) {
    if (!(error instanceof PbxprojError)) throw error;
    item.manual.push({ why: `${rel5}: the wizard could not read it as an Xcode project, so nothing was removed from it (${error.message})` });
    return item;
  }
  const { units, stuck } = unitsOf(project);
  if (stuck) {
    item.manual.push({ why: `${rel5}: ${stuck}, so nothing was removed from it` });
    return item;
  }
  if (units.length === 0) return null;
  const dedupe = (splices) => {
    const seen = /* @__PURE__ */ new Set();
    return splices.filter((splice) => !seen.has(`${splice.start}:${splice.end}`) && seen.add(`${splice.start}:${splice.end}`));
  };
  const auto = dedupe(units.filter((unit) => unit.intact).flatMap((unit) => unit.splices));
  const asks = units.filter((unit) => !unit.intact);
  const everything = dedupe(units.flatMap((unit) => unit.splices));
  try {
    const result = applySplices(Buffer.from(text, "utf8"), everything).toString("utf8");
    const again = scan(result);
    if ([...again.byId.keys()].some(hasPrefix)) throw new SpliceError("Mismatch", "objects with the prefix would still be there");
    const listed = new Set(units.flatMap((unit) => unit.ids));
    for (const object of again.byId.values()) {
      for (const entry of object.dict.entries) {
        if (entry.value.kind === "list" && entry.value.items.some((i) => i.value.kind === "string" && listed.has(i.value.value))) {
          throw new SpliceError("Mismatch", "a list would still name a removed object");
        }
      }
    }
  } catch (error) {
    if (!(error instanceof SpliceError) && !(error instanceof PbxprojError)) throw error;
    item.manual.push({ why: `${rel5}: removing the objects would leave a project that does not read back as expected, so nothing was removed from it` });
    return item;
  }
  item.auto = auto;
  for (const unit of asks) {
    item.asks.push({ splices: unit.splices.filter((splice) => !auto.some((a) => a.start === splice.start && a.end === splice.end)), why: `${rel5}: the object for ${unit.label} was changed after the wizard wrote it` });
  }
  return item;
}
function* projectFiles(io, root) {
  const skip = new Set(SCAN_SKIP_FOLDERS.map((name) => name.toLowerCase()));
  let visited = 0;
  const walk2 = function* (folder) {
    let entries;
    try {
      entries = io.fs.readdirSync(folder, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of [...entries].sort((a, b) => a.name < b.name ? -1 : 1)) {
      const full = io.path.join(folder, entry.name);
      if (entry.isDirectory()) {
        if (!skip.has(entry.name.toLowerCase())) yield* walk2(full);
      } else if (entry.isFile() && entry.name === "project.pbxproj") {
        yield full;
      }
      visited += 1;
      if (visited > MAX_SCAN_FILES) return;
    }
  };
  yield* walk2(root);
}
var pbxprojUndoHandler = {
  name: "pbxproj",
  async collect(io, root) {
    const files = [];
    for (const file of projectFiles(io, root)) {
      let bytes;
      try {
        if (io.fs.statSync(file).size > MAX_SCAN_FILE_BYTES * 8) continue;
        bytes = io.fs.readFileSync(file);
      } catch {
        continue;
      }
      let text;
      try {
        text = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes);
      } catch {
        continue;
      }
      const item = undoItemFor(text, file, io.path.relative(root, file));
      if (item) files.push(item);
    }
    return files;
  }
};

// src/bare/ios/podfile.ts
var PODFILE_TAG = "podfile-frameworks";
var FRAMEWORKS_LINE = "use_frameworks! :linkage => :dynamic";
var FIREBASE_DYNAMIC_FROM = 26;
var MANUAL_STEP = `Add \`${FRAMEWORKS_LINE}\` inside your app target in ios/Podfile, before \`use_react_native!\`.`;
var STOCK = {
  first: "linkage = ENV['USE_FRAMEWORKS']",
  condition: "if linkage != nil",
  puts: 'Pod::UI.puts "Configuring Pod with #{linkage}ally linked Frameworks".green',
  call: "use_frameworks! :linkage => linkage.to_sym",
  last: "end"
};
function linesOf2(text) {
  const lines = [];
  let start2 = 0;
  for (const raw of text.split("\n")) {
    lines.push({ text: raw.replace(/\r$/, ""), start: start2 });
    start2 += raw.length + 1;
  }
  return lines;
}
function codeFlags(lines) {
  let block = false;
  return lines.map((line2) => {
    if (/^=begin\b/.test(line2.text)) {
      block = true;
      return false;
    }
    if (/^=end\b/.test(line2.text)) {
      block = false;
      return false;
    }
    return !block && line2.text.trim() !== "" && !line2.text.trimStart().startsWith("#");
  });
}
function stockLines(lines) {
  const inBlock = /* @__PURE__ */ new Set();
  const at = (i) => i < lines.length ? lines[i].text.trim() : null;
  for (let i = 0; i < lines.length; i += 1) {
    if (at(i) !== STOCK.first || at(i + 1) !== STOCK.condition) continue;
    let next = i + 2;
    if (at(next) === STOCK.puts) next += 1;
    if (at(next) === STOCK.call && at(next + 1) === STOCK.last) for (let j = i; j <= next + 1; j += 1) inBlock.add(j);
  }
  return inBlock;
}
var manual4 = (file, why) => ({ kind: "manual", why: `${file}: ${why}`, snippet: FRAMEWORKS_LINE, file });
function planPodfile(text, file, firebaseMajor) {
  const legacy = legacyDecision(text, { label: file, comment: "#", names: ["use-frameworks"], tags: [PODFILE_TAG], snippet: FRAMEWORKS_LINE });
  if (legacy) return legacy;
  if (firebaseMajor < FIREBASE_DYNAMIC_FROM) return { kind: "already", why: `React Native Firebase ${firebaseMajor} does not need dynamic frameworks.` };
  const lines = linesOf2(text);
  const code = codeFlags(lines);
  const stock = stockLines(lines);
  const live = lines.map((line2, i) => ({ line: line2, i })).filter(({ i }) => code[i] && !stock.has(i));
  if (live.some(({ line: line2 }) => /USE_FRAMEWORKS/.test(line2.text))) {
    return manual4(file, `the Podfile uses ENV['USE_FRAMEWORKS'] in a form other than the one in the React Native template, so the wizard cannot tell which linkage it sets. ${MANUAL_STEP}`);
  }
  const calls2 = live.filter(({ line: line2 }) => /\buse_frameworks!/.test(line2.text));
  const dynamic = (t) => /^\s*use_frameworks!\s*(?:#.*)?$/.test(t) || /\blinkage\s*(?:=>\s*|:\s*)(?::dynamic|(['"])dynamic\1)(?!\w)/.test(t);
  if (calls2.some(({ line: line2 }) => /\blinkage\s*(?:=>\s*|:\s*)(?::static|(['"])static\1)(?!\w)/.test(line2.text))) {
    return manual4(file, `the Podfile sets static linkage (\`:linkage => :static\`), but React Native Firebase needs dynamic frameworks. ${MANUAL_STEP}`);
  }
  if (calls2.some(({ line: line2 }) => !dynamic(line2.text))) {
    return manual4(file, `the Podfile calls use_frameworks! with a linkage the wizard cannot read. ${MANUAL_STEP}`);
  }
  if (calls2.length > 0) return { kind: "already", why: `${file} already uses dynamic frameworks.` };
  const targets = live.filter(({ line: line2 }) => /^target\s+(['"]).+\1\s+do\s*(?:#.*)?$/.test(line2.text));
  if (targets.length !== 1) {
    return manual4(file, `${targets.length === 0 ? "the Podfile has no top-level `target '...' do` block for the app" : "the Podfile has more than one top-level target, so the wizard cannot tell which is the app"}. ${MANUAL_STEP}`);
  }
  const targetAt = targets[0].i;
  const end = live.find(({ line: line2, i }) => i > targetAt && /^end\b/.test(line2.text));
  const limit = end ? end.i : lines.length;
  const anchor = live.find(({ line: line2, i }) => i > targetAt && i < limit && /^\s*use_react_native!(?:\s*\(|\s|$)/.test(line2.text));
  if (!anchor) return manual4(file, `the app target does not call \`use_react_native!\`. ${MANUAL_STEP}`);
  const indent = /^[ \t]*/.exec(anchor.line.text)[0];
  return mergeBlock(text, { file, tag: PODFILE_TAG, comment: "#", anchor: anchor.line.start, body: `${indent}${FRAMEWORKS_LINE}`, indent });
}
var isFile2 = (io, file) => {
  try {
    return io.fs.statSync(file).isFile();
  } catch {
    return false;
  }
};
function podCommand(io, root) {
  const bundled = isFile2(io, io.path.join(root, "Gemfile"));
  return bundled ? { tool: "bundle", args: ["exec", "pod", "install"], text: "bundle exec pod install" } : { tool: "pod", args: ["install"], text: "pod install" };
}
var STATIC_WARNING = "React Native Firebase needs dynamic frameworks, so `pod install` must not run with USE_FRAMEWORKS=static in the environment.";
async function offerPodInstall(io, input) {
  const command = podCommand(io, input.root);
  const ios = io.path.join(input.root, "ios");
  if (io.platform !== "darwin") {
    io.out(`CocoaPods runs on macOS only. On a Mac, run in ios/: ${command.text}
`);
    return { status: "not-macos" };
  }
  if (String(io.env.USE_FRAMEWORKS ?? "").trim().toLowerCase() === "static") {
    io.err(`${STATIC_WARNING} Unset it (unset USE_FRAMEWORKS) and run in ios/: ${command.text}
`);
    return { status: "blocked", manual: { id: "pod-install", label: "ios/Podfile.lock", line: `Unset USE_FRAMEWORKS, then run in ios/: ${command.text}` } };
  }
  let accepted = input.pods || input.yes;
  if (!accepted && io.isTTY) accepted = await io.confirm(`Run \`${command.text}\` in ios/ now?`, { defaultYes: true }) !== "no";
  if (!accepted) {
    io.out(`Not run. When you are ready, run in ios/: ${command.text}
`);
    return { status: "declined" };
  }
  io.out(`Running in ios/: ${command.text}
`);
  const code = await new Promise((resolve) => {
    let child;
    try {
      const invocation = invoke(command.tool, command.args, io.platform, io.env);
      child = io.spawn(invocation.file, invocation.args, { cwd: ios, ...invocation.env ? { env: invocation.env } : {}, shell: false, windowsHide: true, stdio: "inherit" });
    } catch (error) {
      resolve(error instanceof Error ? error : new Error(String(error)));
      return;
    }
    child.on("error", (error) => resolve(error));
    child.on("close", (exit) => resolve(exit ?? 1));
  });
  if (code === 0) return { status: "ran" };
  const why = code instanceof Error ? code.message : `exit code ${code}`;
  io.err(`\`${command.text}\` did not finish (${why}). The files above are changed. Run it yourself, in the ios/ folder: ${command.text}
`);
  return { status: "failed", manual: { id: "pod-install", label: "ios/Podfile.lock", line: `Run in ios/: ${command.text}` } };
}

// src/bare/ios/pod-lock.ts
var SDK_POD = "EspressoNotifyTransport";
var SDK_FOLDER = ["node_modules", "@espresso-notify", "react-native"];
function sdkHasNativeCode(io, root) {
  const base = io.path.join(root, ...SDK_FOLDER);
  return isDir(io, io.path.join(base, "ios")) || isDir(io, io.path.join(base, "android"));
}
function podLockCheck(io, root) {
  if (!sdkHasNativeCode(io, root)) return null;
  const lock = readText(io, io.path.join(root, "ios", "Podfile.lock"));
  if (lock === null) return "Check ios/Podfile.lock: it was not found after `pod install`.";
  const listed = new RegExp(`^\\s*-\\s+"?${SDK_POD}[\\s("/]`, "m").test(lock);
  return listed ? `Check ios/Podfile.lock: it lists ${SDK_POD}, the native module of the SDK. It links itself; nothing was added to your Podfile for it.` : `Check ios/Podfile.lock: it does not list ${SDK_POD}, the native module of the SDK. Run \`pod install\` again and look at its output.`;
}

// src/bare/android/gradle.ts
var ROOT_TAG = "gradle-root";
var APP_TAG = "gradle-app";
var dialectOf = (file) => /\.kts$/i.test(file) ? "kotlin" : "groovy";
var classpathLine = () => `classpath("com.google.gms:google-services:${GOOGLE_SERVICES_VERSION}")`;
function appLines(dialect, unit = "    ") {
  const apply = dialect === "kotlin" ? 'apply(plugin = "com.google.gms.google-services")' : "apply plugin: 'com.google.gms.google-services'";
  return ['if (file("google-services.json").exists()) {', `${unit}${apply}`, "}"];
}
function scan2(text) {
  const code = text.split("");
  const masked = text.split("");
  const blank = (arrays, from, to) => {
    for (const array of arrays) for (let i = from; i < to; i += 1) if (array[i] !== "\n" && array[i] !== "\r") array[i] = " ";
  };
  let at = 0;
  while (at < text.length) {
    const c = text[at];
    const next = text[at + 1];
    if (c === "/" && next === "/") {
      const end = text.indexOf("\n", at);
      const stop2 = end < 0 ? text.length : end;
      blank([code, masked], at, stop2);
      at = stop2;
    } else if (c === "/" && next === "*") {
      const end = text.indexOf("*/", at + 2);
      const stop2 = end < 0 ? text.length : end + 2;
      blank([code, masked], at, stop2);
      at = stop2;
    } else if ((c === '"' || c === "'") && text.startsWith(c.repeat(3), at)) {
      const end = text.indexOf(c.repeat(3), at + 3);
      const stop2 = end < 0 ? text.length : end + 3;
      blank([masked], at + 3, Math.max(at + 3, stop2 - 3));
      at = stop2;
    } else if (c === '"' || c === "'") {
      let end = at + 1;
      while (end < text.length && text[end] !== c && text[end] !== "\n") end += text[end] === "\\" ? 2 : 1;
      const stop2 = Math.min(end, text.length);
      blank([masked], at + 1, stop2);
      at = text[stop2] === c ? stop2 + 1 : stop2;
    } else {
      at += 1;
    }
  }
  return { code: code.join(""), masked: masked.join("") };
}
function linesOf3(masked) {
  const lines = [];
  let start2 = 0;
  let depth = 0;
  for (const raw of masked.split("\n")) {
    const opens = (raw.match(/\{/g) ?? []).length;
    const closes = (raw.match(/\}/g) ?? []).length;
    lines.push({ text: raw.replace(/\r$/, ""), start: start2, depth, after: depth + opens - closes });
    depth += opens - closes;
    start2 += raw.length + 1;
  }
  return lines;
}
var indentOf2 = (line2) => /^[ \t]*/.exec(line2)[0];
var unitOf = (text) => /^\t/m.test(text) && !/^ {2,}\S/m.test(text) ? "	" : "    ";
function manual5(file, why, snippet) {
  return { kind: "manual", why: `${file}: ${why}`, snippet, file };
}
var hasBlock = (text, tag) => {
  const { blocks, malformed } = findBlocks(text, "//");
  return blocks.some((block) => block.tag === tag) || malformed.some((problem) => problem.tag === tag);
};
function planGradleRoot(text, file) {
  const snippet = classpathLine();
  const step = `Add \`${snippet}\` to the \`dependencies\` block inside \`buildscript\` in ${file}.`;
  const legacy = legacyDecision(text, { label: file, comment: "//", names: ["google-services"], tags: [ROOT_TAG], snippet });
  if (legacy) return legacy;
  const { code, masked } = scan2(text);
  if (!hasBlock(text, ROOT_TAG) && /com\.google\.gms[:.]google-services/.test(code)) {
    return { kind: "already", why: `${file} already has the google-services plugin.` };
  }
  const lines = linesOf3(masked);
  const open = lines.findIndex((line2) => line2.depth === 0 && /^\s*buildscript\s*\{\s*$/.test(line2.text));
  if (open < 0) return manual5(file, `there is no top-level \`buildscript {\` block. ${step}`, snippet);
  const close2 = lines.findIndex((line2, i) => i > open && line2.after === 0);
  if (close2 < 0) return manual5(file, `the braces of the \`buildscript\` block do not balance. ${step}`, snippet);
  const deps = lines.findIndex((line2, i) => i > open && i < close2 && line2.depth === 1 && line2.after === 2 && /^\s*dependencies\s*\{\s*$/.test(line2.text));
  if (deps < 0) return manual5(file, `there is no multi-line \`dependencies {\` block inside \`buildscript\`. ${step}`, snippet);
  const next = lines[deps + 1];
  const inner = next && next.text.trim() !== "" && !next.text.trimStart().startsWith("}") ? indentOf2(next.text) : `${indentOf2(lines[deps].text)}${unitOf(text)}`;
  const anchor = next ? next.start : null;
  const merged = mergeBlock(text, { file, tag: ROOT_TAG, comment: "//", anchor, body: `${inner}${snippet}`, indent: inner });
  return merged.kind === "manual" ? { ...merged, why: `${merged.why} ${step}`, snippet } : merged;
}
function planGradleApp(text, file) {
  const dialect = dialectOf(file);
  const unit = unitOf(text);
  const snippet = appLines(dialect, unit).join("\n");
  const step = `Add these lines at the end of ${file}:
${snippet}`;
  const legacy = legacyDecision(text, { label: file, comment: "//", names: ["google-services"], tags: [APP_TAG], snippet });
  if (legacy) return legacy;
  const { code } = scan2(text);
  if (!hasBlock(text, APP_TAG) && /com\.google\.gms\.google-services/.test(code)) {
    return { kind: "already", why: `${file} already applies the google-services plugin.` };
  }
  if (!/com\.android\.application/.test(code)) {
    return manual5(file, "it is not an Android application module: there is no `com.android.application` plugin. If this is the app, " + step, snippet);
  }
  const merged = mergeBlock(text, { file, tag: APP_TAG, comment: "//", anchor: text.length, body: appLines(dialect, unit).join("\n") });
  return merged.kind === "manual" ? { ...merged, why: `${merged.why} ${step}`, snippet } : merged;
}
function planGradle(root, app) {
  const plan = { root: planGradleRoot(root.text, root.file), app: planGradleApp(app.text, app.file) };
  if (plan.root.kind !== "manual" && plan.app.kind !== "manual") return plan;
  const toManual = (result, file, snippet) => result.kind === "edit" ? manual5(file, "it was left alone because the other Gradle file could not be changed, and the two go together.", snippet) : result;
  return {
    root: toManual(plan.root, root.file, classpathLine()),
    app: toManual(plan.app, app.file, appLines(dialectOf(app.file), unitOf(app.text)).join("\n"))
  };
}

// src/bare/ios/plist.ts
var BG_MODE = "remote-notification";
var BG_MODES_KEY = "UIBackgroundModes";
var APS_KEY = "aps-environment";
var APS_VALUE = "development";
var BG_MODES_TAG = "plist-bg-modes";
var APS_TAG = "entitlements-aps";
var TAG2 = /<(\/?)([A-Za-z_][\w:.-]*)((?:\s+[\w:.-]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>/y;
function parse3(text) {
  const root = { name: "#root", start: 0, openEnd: 0, closeStart: null, end: text.length, children: [], text: "" };
  const stack = [root];
  let at = 0;
  for (; ; ) {
    const lt = text.indexOf("<", at);
    if (lt < 0) break;
    const top = stack[stack.length - 1];
    const skip = (opener, closer) => {
      if (!text.startsWith(opener, lt)) return false;
      const end = text.indexOf(closer, lt + opener.length);
      at = end < 0 ? -1 : end + closer.length;
      return true;
    };
    if (skip("<!--", "-->") || skip("<![CDATA[", "]]>") || skip("<?", "?>") || skip("<!", ">")) {
      if (at < 0) return null;
      continue;
    }
    TAG2.lastIndex = lt;
    const tag = TAG2.exec(text);
    if (!tag) return null;
    at = TAG2.lastIndex;
    if (tag[1]) {
      if (stack.length < 2 || top.name !== tag[2]) return null;
      top.closeStart = lt;
      top.end = at;
      top.text = text.slice(top.openEnd, lt);
      stack.pop();
    } else {
      const element = { name: tag[2], start: lt, openEnd: at, closeStart: null, end: at, children: [], text: "" };
      top.children.push(element);
      if (!tag[4]) stack.push(element);
    }
  }
  return stack.length === 1 ? root.children : null;
}
function readTopDict(text) {
  const tree = parse3(text);
  const plist = tree?.find((element) => element.name === "plist");
  const dict = plist?.children.length === 1 && plist.children[0].name === "dict" ? plist.children[0] : null;
  if (!dict || dict.closeStart === null || dict.children.length % 2 !== 0) return null;
  const entries = [];
  for (let i = 0; i < dict.children.length; i += 2) {
    const keyElement = dict.children[i];
    if (keyElement.name !== "key" || keyElement.closeStart === null) return null;
    entries.push({ key: keyElement.text.trim(), keyElement, value: dict.children[i + 1] });
  }
  return { dict, close: dict.closeStart, entries };
}
var lineStart2 = (text, at) => text.lastIndexOf("\n", at - 1) + 1;
var startsItsLine = (text, at) => /^[ \t]*$/.test(text.slice(lineStart2(text, at), at));
var indentOfLine = (text, at) => /^[ \t]*/.exec(text.slice(lineStart2(text, at)))[0];
function unitOf2(text, dict, firstChild) {
  if (firstChild && startsItsLine(text, firstChild.start)) {
    const inner = indentOfLine(text, firstChild.start);
    const outer = startsItsLine(text, dict.start) ? indentOfLine(text, dict.start) : "";
    if (inner.startsWith(outer) && inner.length > outer.length) return inner.slice(outer.length);
  }
  return "	";
}
var manual6 = (file, why, snippet) => ({ kind: "manual", why, snippet, file });
function unexpected(file, snippet) {
  return manual6(file, `${file} does not have the shape the wizard edits (a property list with one dictionary at the top, its closing tag on a line of its own).`, snippet);
}
function planInfoPlist(text, file) {
  const snippet = [`<key>${BG_MODES_KEY}</key>`, "<array>", `	<string>${BG_MODE}</string>`, "</array>"].join("\n");
  const top = readTopDict(text);
  if (!top) return unexpected(file, snippet);
  const { dict, close: close2, entries } = top;
  const found = entries.find((entry) => entry.key === BG_MODES_KEY);
  if (found) {
    const array = found.value;
    if (array.name !== "array") return manual6(file, `${BG_MODES_KEY} in ${file} is not an array.`, `<string>${BG_MODE}</string>`);
    if (array.children.some((child) => child.name === "string" && child.text.trim() === BG_MODE)) {
      return { kind: "already", why: `${BG_MODES_KEY} in ${file} already has ${BG_MODE}.` };
    }
    if (array.closeStart === null || !startsItsLine(text, array.closeStart) || array.children.some((child) => child.name !== "string")) {
      return manual6(file, `${BG_MODES_KEY} in ${file} is not an array of strings with its closing tag on a line of its own.`, `<string>${BG_MODE}</string>`);
    }
    const first = array.children[0];
    const unit2 = unitOf2(text, array, first);
    const indent2 = first && startsItsLine(text, first.start) ? indentOfLine(text, first.start) : `${indentOfLine(text, array.closeStart)}${unit2}`;
    return mergeBlock(text, {
      file,
      tag: BG_MODES_TAG,
      comment: "<!--",
      anchor: lineStart2(text, array.closeStart),
      body: `${indent2}<string>${BG_MODE}</string>`,
      indent: indent2
    });
  }
  if (!startsItsLine(text, close2)) return unexpected(file, snippet);
  const firstKey = dict.children[0];
  const unit = unitOf2(text, dict, firstKey);
  const indent = firstKey && startsItsLine(text, firstKey.start) ? indentOfLine(text, firstKey.start) : `${indentOfLine(text, close2)}${unit}`;
  const body = [`${indent}<key>${BG_MODES_KEY}</key>`, `${indent}<array>`, `${indent}${unit}<string>${BG_MODE}</string>`, `${indent}</array>`].join("\n");
  return mergeBlock(text, { file, tag: BG_MODES_TAG, comment: "<!--", anchor: lineStart2(text, close2), body, indent });
}
function entitlementsContent(dirNew) {
  const body = ['<plist version="1.0">', "<dict>", `	<key>${APS_KEY}</key>`, `	<string>${APS_VALUE}</string>`, "</dict>", "</plist>", ""].join("\n");
  const head = ['<?xml version="1.0" encoding="UTF-8"?>', '<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">'];
  return `${head.join("\n")}
${createdHeader("<!--", body, dirNew)}
${body}`;
}
function planEmptyEntitlements(text, file, snippet) {
  const plist = parse3(text)?.find((element) => element.name === "plist");
  const dict = plist?.children.length === 1 && plist.children[0].name === "dict" ? plist.children[0] : null;
  if (!dict || dict.closeStart !== null) return null;
  const start2 = lineStart2(text, dict.start);
  const newline = text.indexOf("\n", dict.start);
  const end = newline < 0 ? text.length : newline + 1;
  if (!/^[ \t]*<dict\s*\/>[ \t]*\r?\n?$/.test(text.slice(start2, end))) return unexpected(file, snippet);
  const indent = indentOfLine(text, dict.start);
  const unit = indent || "	";
  const body = [`${indent}<dict>`, `${indent}${unit}<key>${APS_KEY}</key>`, `${indent}${unit}<string>${APS_VALUE}</string>`, `${indent}</dict>`].join("\n");
  return replaceWithBlock(text, { file, tag: APS_TAG, comment: "<!--", anchor: start2, body, indent }, { start: start2, end });
}
function planEntitlements(text, file, dirNew = false, options = {}) {
  if (text === null) {
    return { create: true, result: { kind: "edit", splices: [{ start: 0, end: 0, text: entitlementsContent(dirNew), why: "create the entitlements file with the push capability" }] } };
  }
  const snippet = [`<key>${APS_KEY}</key>`, `<string>${APS_VALUE}</string>`].join("\n");
  const top = readTopDict(text);
  if (!top && options.emptyDict) {
    const empty = planEmptyEntitlements(text, file, snippet);
    if (empty) return { create: false, result: empty };
  }
  if (!top || !startsItsLine(text, top.close)) return { create: false, result: unexpected(file, snippet) };
  if (top.entries.some((entry) => entry.key === APS_KEY)) {
    return { create: false, result: { kind: "already", why: `${file} already has ${APS_KEY}.` } };
  }
  const { dict, close: close2 } = top;
  const firstKey = dict.children[0];
  const unit = unitOf2(text, dict, firstKey);
  const indent = firstKey && startsItsLine(text, firstKey.start) ? indentOfLine(text, firstKey.start) : `${indentOfLine(text, close2)}${unit}`;
  const body = [`${indent}<key>${APS_KEY}</key>`, `${indent}<string>${APS_VALUE}</string>`].join("\n");
  return { create: false, result: mergeBlock(text, { file, tag: APS_TAG, comment: "<!--", anchor: lineStart2(text, close2), body, indent }) };
}

// src/bare/android/manifest.ts
var PERMISSION = "android.permission.POST_NOTIFICATIONS";
var PERMISSION_TAG = "android-permission";
var PERMISSION_LINE = `<uses-permission android:name="${PERMISSION}"/>`;
var lineStart3 = (text, at) => text.lastIndexOf("\n", at - 1) + 1;
var startsItsLine2 = (text, at) => /^[ \t]*$/.test(text.slice(lineStart3(text, at), at));
var indentOfLine2 = (text, at) => /^[ \t]*/.exec(text.slice(lineStart3(text, at)))[0];
function nameOf(text, element) {
  const match = /\bandroid:name\s*=\s*(?:"([^"]*)"|'([^']*)')/.exec(text.slice(element.start, element.openEnd));
  return match ? match[1] ?? match[2] : null;
}
var manual7 = (file, why) => ({ kind: "manual", why: `${file}: ${why}`, snippet: PERMISSION_LINE, file });
function planManifest(text, file) {
  const tree = parse3(text);
  const root = tree?.find((element) => element.name === "manifest");
  if (!tree || !root || root.closeStart === null) {
    return manual7(file, "it is not an XML file the wizard can read (a `<manifest>` element that opens and closes). Add the line inside <manifest>, before <application.");
  }
  if (root.children.some((child) => child.name === "uses-permission" && nameOf(text, child) === PERMISSION)) {
    return { kind: "already", why: `${file} already declares ${PERMISSION}.` };
  }
  const applications = root.children.filter((child) => child.name === "application");
  if (applications.length !== 1) {
    return manual7(file, `${applications.length === 0 ? "it has no <application> element" : "it has more than one <application> element"}. Add the line inside <manifest>, before <application.`);
  }
  const application = applications[0];
  if (!startsItsLine2(text, application.start)) {
    return manual7(file, "<application is not at the start of its line. Add the line inside <manifest>, before <application.");
  }
  const indent = indentOfLine2(text, application.start);
  return mergeBlock(text, { file, tag: PERMISSION_TAG, comment: "<!--", anchor: lineStart3(text, application.start), body: `${indent}${PERMISSION_LINE}`, indent });
}

// src/bare/ios/appdelegate.ts
var IMPORT_TAG2 = "appdelegate-import";
var CONFIGURE_TAG = "appdelegate-firebase";
var languageOf = (file) => /\.swift$/i.test(file) ? "swift" : /\.(mm|m)$/i.test(file) ? "objc" : null;
var SWIFT = {
  import: "import FirebaseCore",
  hasImport: /^[ \t]*(?:@testable[ \t]+)?import[ \t]+Firebase(?:Core)?[ \t]*$/m,
  anyImport: /^[ \t]*(?:@testable[ \t]+)?import[ \t]+\w/,
  configured: /\bFirebaseApp\s*\.\s*configure\s*\(/,
  open: 'if Bundle.main.path(forResource: "GoogleService-Info", ofType: "plist") != nil {',
  call: "FirebaseApp.configure()"
};
var OBJC = {
  import: "#import <Firebase.h>",
  hasImport: /^[ \t]*(?:#[ \t]*(?:import|include)[ \t]*[<"]Firebase(?:\.h|Core\/)|@import[ \t]+Firebase)/m,
  anyImport: /^[ \t]*(?:#[ \t]*(?:import|include)[ \t]|@import[ \t])/,
  configured: /\[\s*FIRApp\s+configure/,
  open: 'if ([[NSBundle mainBundle] pathForResource:@"GoogleService-Info" ofType:@"plist"]) {',
  call: "[FIRApp configure];"
};
function mask(text, language) {
  const out = text.split("");
  const blank = (from, to) => {
    for (let i = from; i < to; i += 1) if (out[i] !== "\n" && out[i] !== "\r") out[i] = " ";
  };
  let at = 0;
  while (at < text.length) {
    const c = text[at];
    const next = text[at + 1];
    if (c === "/" && next === "/") {
      const end = text.indexOf("\n", at);
      const stop2 = end < 0 ? text.length : end;
      blank(at, stop2);
      at = stop2;
    } else if (c === "/" && next === "*") {
      let depth = 1;
      let i = at + 2;
      while (i < text.length && depth > 0) {
        if (text[i] === "/" && text[i + 1] === "*" && language === "swift") {
          depth += 1;
          i += 2;
        } else if (text[i] === "*" && text[i + 1] === "/") {
          depth -= 1;
          i += 2;
        } else i += 1;
      }
      blank(at, i);
      at = i;
    } else if (language === "swift" && text.startsWith('"""', at)) {
      const end = text.indexOf('"""', at + 3);
      const stop2 = end < 0 ? text.length : end + 3;
      blank(at, stop2);
      at = stop2;
    } else if (c === '"' || language === "objc" && c === "'") {
      let i = at + 1;
      while (i < text.length && text[i] !== c && text[i] !== "\n") i += text[i] === "\\" ? 2 : 1;
      blank(at, Math.min(i + 1, text.length));
      at = Math.min(i + 1, text.length);
    } else at += 1;
  }
  return out.join("");
}
var lineStartOf = (text, at) => text.lastIndexOf("\n", at - 1) + 1;
var lineEndAfter2 = (text, at) => {
  const newline = text.indexOf("\n", at);
  return newline < 0 ? text.length : newline + 1;
};
var indentAt = (text, at) => /^[ \t]*/.exec(text.slice(lineStartOf(text, at)))[0];
function closeOf(masked, open) {
  let depth = 0;
  for (let i = open; i < masked.length; i += 1) {
    if (masked[i] === "{") depth += 1;
    else if (masked[i] === "}") {
      depth -= 1;
      if (depth === 0) return i;
    }
  }
  return -1;
}
function snippetFor3(language) {
  const k = language === "swift" ? SWIFT : OBJC;
  return [k.import, "", k.open, `  ${k.call}`, "}"].join("\n");
}
var manual8 = (file, language, why) => ({ kind: "manual", why: `${file}: ${why}`, snippet: snippetFor3(language), file });
function together(file, language, parts) {
  const bad2 = parts.find((part) => part.kind === "manual");
  if (bad2 && bad2.kind === "manual") return { ...bad2, snippet: snippetFor3(language) };
  const splices = parts.flatMap((part) => part.kind === "edit" ? part.splices : []);
  if (splices.length > 0) return { kind: "edit", splices };
  return { kind: "already", why: `${file} already starts Firebase.` };
}
function planAppDelegate(text, file) {
  const language = languageOf(file);
  if (!language) return { kind: "manual", why: `${file} is not an app delegate the wizard knows (Swift or Objective-C).`, snippet: snippetFor3("swift"), file };
  const k = language === "swift" ? SWIFT : OBJC;
  const legacy = legacyDecision(text, { label: file, comment: "//", names: ["firebase-import", "firebase-configure"], tags: [IMPORT_TAG2, CONFIGURE_TAG], snippet: snippetFor3(language) });
  if (legacy) return legacy;
  const masked = mask(text, language);
  const configure = k.configured.exec(masked);
  if (configure) {
    const guarded = /\b(?:if|guard)\b[^\n{]*GoogleService-Info/.test(text.slice(Math.max(0, configure.index - 400), configure.index));
    return {
      kind: "already",
      why: guarded ? `${file} already starts Firebase.` : `${file} calls ${k.call.replace(/;$/, "")} without checking that GoogleService-Info.plist is in the app, so the app aborts at launch until you add the file.`
    };
  }
  const found = /\bdidFinishLaunchingWithOptions\b/.exec(masked);
  if (!found) return manual8(file, language, "there is no `didFinishLaunchingWithOptions` method to start Firebase in");
  const signatureStart = language === "swift" ? masked.lastIndexOf("func", found.index) : masked.lastIndexOf("-", found.index);
  const head = signatureStart >= 0 ? masked.slice(signatureStart, found.index) : "";
  const looksRight = language === "swift" ? /^func\s+application\s*\(/.test(head) : /^-\s*\(\s*BOOL\s*\)\s*application\s*:/.test(head);
  if (!looksRight || /[{};]/.test(head)) return manual8(file, language, "the signature of `didFinishLaunchingWithOptions` is not in the usual form");
  const open = masked.indexOf("{", found.index);
  const between = open < 0 ? "" : masked.slice(found.index, open);
  if (open < 0 || between.includes(";") || between.includes("}")) return manual8(file, language, "the body of `didFinishLaunchingWithOptions` was not found");
  const close2 = closeOf(masked, open);
  if (close2 < 0) return manual8(file, language, "the braces of the file do not pair up");
  const bodyLines = [];
  let cursor = open + 1;
  while (cursor < close2) {
    const end = Math.min(lineEndAfter2(masked, cursor), close2);
    const raw = masked.slice(cursor, end);
    if (raw.trim() !== "") bodyLines.push({ start: cursor, text: raw.replace(/\r?\n$/, "") });
    cursor = lineEndAfter2(masked, cursor);
  }
  if (masked.slice(open + 1, lineEndAfter2(masked, open)).trim() !== "") {
    return manual8(file, language, "the body of `didFinishLaunchingWithOptions` has code on the line of its opening brace");
  }
  if (bodyLines.length === 0) return manual8(file, language, "the body of `didFinishLaunchingWithOptions` is empty");
  const signatureIndent = indentAt(text, signatureStart);
  const first = bodyLines[0];
  const bodyIndent = /^[ \t]*/.exec(first.text)[0];
  const unit = bodyIndent.startsWith(signatureIndent) && bodyIndent.length > signatureIndent.length ? bodyIndent.slice(signatureIndent.length) : "  ";
  const hasReturn = /(?:^|[\s;{}])return\b/.test(masked.slice(open + 1, close2));
  const guard = (indent) => [`${indent}${k.open}`, `${indent}${unit}${k.call}`, `${indent}}`].join("\n");
  let importPart = { kind: "already", why: "the import is there" };
  const textLines = text.split("\n");
  const noBom = (line2) => line2.replace(/^\uFEFF/, "");
  const importThere = masked.split("\n").some((line2, i) => k.anyImport.test(noBom(line2)) && k.hasImport.test(noBom(textLines[i])));
  if (!importThere) {
    const lines = masked.split("\n");
    let last = -1;
    let offset = 0;
    let depth = 0;
    for (let i = 0; i < lines.length; i += 1) {
      const line2 = noBom(lines[i].replace(/\r$/, ""));
      if (depth === 0 && k.anyImport.test(line2)) last = offset + lines[i].length + 1;
      for (const c of line2) depth += c === "{" ? 1 : c === "}" ? -1 : 0;
      offset += lines[i].length + 1;
    }
    if (last < 0 || last > text.length) return manual8(file, language, "the file has no import to put the Firebase import next to");
    importPart = mergeBlock(text, { file, tag: IMPORT_TAG2, comment: "//", anchor: last, body: k.import });
  }
  if (language === "swift" && bodyLines.length === 1 && !/^\s*return\b/.test(bodyLines[0].text)) {
    const after = lineEndAfter2(text, close2);
    if (!/^[ \t]*\r?\n?$/.test(text.slice(close2 + 1, after))) return manual8(file, language, "the method `didFinishLaunchingWithOptions` shares its last line with other code");
    const hasWindow = /\b(?:var|let)\s+window\b/.test(masked);
    const method = [
      "",
      ...hasWindow ? [] : [`${signatureIndent}var window: UIWindow?`, ""],
      `${signatureIndent}func application(`,
      `${signatureIndent}${unit}_ application: UIApplication,`,
      `${signatureIndent}${unit}willFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil`,
      `${signatureIndent}) -> Bool {`,
      guard(`${signatureIndent}${unit}`),
      `${signatureIndent}${unit}return true`,
      `${signatureIndent}}`
    ].join("\n");
    const block2 = mergeBlock(text, { file, tag: CONFIGURE_TAG, comment: "//", anchor: after, body: method, indent: signatureIndent });
    return together(file, language, [importPart, block2]);
  }
  if (language === "swift" && !hasReturn) return manual8(file, language, "the body of `didFinishLaunchingWithOptions` is not in a form the wizard knows");
  const block = mergeBlock(text, { file, tag: CONFIGURE_TAG, comment: "//", anchor: first.start, body: guard(bodyIndent), indent: bodyIndent });
  return together(file, language, [importPart, block]);
}

// src/bare/ios/pbxproj/google-service-plist.ts
var GOOGLE_PLIST = "GoogleService-Info.plist";
var PLIST_TYPE = "text.plist.xml";
var plistSnippet = (appName) => `In Xcode: drag ${GOOGLE_PLIST} into the "${appName}" group, tick the "${appName}" target and Copy items if needed.`;
var manual9 = (file, appName, why) => ({ kind: "manual", why: `${file}: ${why}`, snippet: plistSnippet(appName), file });
function planGoogleServiceLink(text, input) {
  const { appName, file } = input;
  if (!input.present) return { kind: "already", why: `${GOOGLE_PLIST} is not in the app yet, so the Xcode project is not changed.` };
  let project;
  try {
    project = scan(text);
  } catch (error) {
    if (error instanceof PbxprojError) return manual9(file, appName, `the wizard could not read it as an Xcode project (${error.message})`);
    throw error;
  }
  const target = findAppTarget(project, appName);
  if (!target) return manual9(file, appName, `it has no single application target (looked for "${appName}")`);
  const configurations = configurationsOf(project, target);
  const found = findAppGroup(project, configurations, appName);
  if (!found || !childrenOf(found.group)) return manual9(file, appName, `it has no group for the files of "${appName}" the wizard recognizes`);
  const { group, folder } = found;
  const parents = parentsOf(project);
  const groupFull = fullPathOf(project, parents, group.id);
  if (groupFull === void 0) return manual9(file, appName, `the group of "${appName}" does not start in the folder of the project`);
  const groupHasPath = stringOf(entryOf(group.dict, "path")?.value) !== void 0;
  const full = `${groupFull || folder}/${GOOGLE_PLIST}`;
  const phases = stringsOf(entryOf(target.dict, "buildPhases")?.value).map((id) => project.byId.get(id)).filter((phase2) => phase2?.isa === "PBXResourcesBuildPhase");
  if (phases.length !== 1) return manual9(file, appName, `the target "${appName}" does not have exactly one Resources phase`);
  const phase = phases[0];
  const inGroup = stringsOf(entryOf(group.dict, "children")?.value);
  const existing = objectsOf(project, "PBXFileReference").find((ref) => inGroup.includes(ref.id) && fullPathOf(project, parents, ref.id) === full);
  const refId = existing?.id ?? objectId("PBXFileReference", full);
  const buildId = objectId("PBXBuildFile", full);
  const phaseFiles = stringsOf(entryOf(phase.dict, "files")?.value);
  const builds = objectsOf(project, "PBXBuildFile").filter((build) => stringOf(entryOf(build.dict, "fileRef")?.value) === refId);
  const wired = builds.find((build) => phaseFiles.includes(build.id));
  if (wired && inGroup.includes(refId)) return { kind: "already", why: `${file} already has ${GOOGLE_PLIST} in the Resources phase of "${appName}".` };
  const splices = [];
  const add = (splice, what) => {
    if (splice) {
      splices.push(splice);
      return null;
    }
    return manual9(file, appName, `${what} is not laid out the way Xcode writes it, so the wizard did not add to it`);
  };
  let failed = null;
  if (!project.byId.has(refId)) {
    failed = add(insertObject(project, "PBXFileReference", refId, GOOGLE_PLIST, fileReferenceBody(PLIST_TYPE, GOOGLE_PLIST, full, groupHasPath), `add ${GOOGLE_PLIST} to the project`), "the list of file references");
  }
  if (!failed && !inGroup.includes(refId)) {
    failed = add(insertListItem(project, group, "children", refId, GOOGLE_PLIST, `put ${GOOGLE_PLIST} in the group of "${appName}"`), `the group of "${appName}"`);
  }
  if (!failed && !wired) {
    const usable = builds[0]?.id ?? buildId;
    if (!builds[0]) {
      failed = add(insertObject(project, "PBXBuildFile", buildId, `${GOOGLE_PLIST} in Resources`, `{isa = PBXBuildFile; fileRef = ${refId} /* ${GOOGLE_PLIST} */; }`, `build ${GOOGLE_PLIST} with the app`), "the list of build files");
    }
    if (!failed) failed = add(insertListItem(project, phase, "files", usable, `${GOOGLE_PLIST} in Resources`, `copy ${GOOGLE_PLIST} into the app`), "the Resources phase");
  }
  if (failed) return failed;
  return { kind: "edit", splices };
}

// src/bare/native.ts
var relative = (io, root, file) => io.path.relative(root, file).split(io.path.sep).join("/");
var MAX_NATIVE_FILE_BYTES = 1024 * 1024;
var MAX_PROJECT_FILE_BYTES = 8 * 1024 * 1024;
function readUtf8(io, file, limit = MAX_NATIVE_FILE_BYTES) {
  let bytes;
  try {
    if (io.fs.statSync(file).size > limit) return { why: `is larger than ${limit / (1024 * 1024)} MB, so the wizard did not edit it` };
    bytes = io.fs.readFileSync(file);
  } catch (error) {
    return { why: `could not be read (${error.code ?? error.message})` };
  }
  const text = bytes.toString("utf8");
  return Buffer.from(text, "utf8").equals(bytes) ? { text } : { why: "is not saved as UTF-8 text" };
}
var manual10 = (label, why, snippet) => ({ kind: "manual", why: `${label}: ${why}`, snippet, file: label });
function findAppName(io, root, iosEntries) {
  const projects = iosEntries.filter((entry) => entry.directory && entry.name.endsWith(".xcodeproj") && entry.name !== "Pods.xcodeproj").map((entry) => entry.name.slice(0, -".xcodeproj".length)).sort();
  if (projects.length > 0) return projects[0];
  const read = readUtf8(io, io.path.join(root, "app.json"));
  if ("text" in read) {
    try {
      const name = JSON.parse(read.text.replace(/^﻿/, "")).name;
      if (typeof name === "string" && name.trim()) return name.trim();
    } catch {
    }
  }
  return null;
}
function findAppDelegate(io, iosDir, entries, appName) {
  const inFolder = (folder) => {
    for (const name of ["AppDelegate.swift", "AppDelegate.mm", "AppDelegate.m"]) {
      const file = io.path.join(iosDir, folder, name);
      if (isFile(io, file)) return file;
    }
    return null;
  };
  if (appName) {
    const named = inFolder(appName);
    if (named) return named;
  }
  const found = entries.filter((entry) => entry.directory && !/^(Pods|build|DerivedData)$/.test(entry.name) && !entry.name.endsWith(".xcodeproj") && !entry.name.endsWith(".xcworkspace")).map((entry) => inFolder(entry.name)).filter((file) => file !== null);
  return found.length === 1 ? found[0] : null;
}
var findGradle = (io, dir) => ["build.gradle", "build.gradle.kts"].map((name) => io.path.join(dir, name)).find((file) => isFile(io, file)) ?? null;
function allOrNone(parts) {
  if (!parts.some((part) => part.result.kind === "manual")) return parts;
  return parts.map(
    (part) => part.result.kind === "edit" ? { ...part, result: manual10(part.label, "it was left alone because another change in its group could not be made, and they go together.", part.snippet) } : part
  );
}
function toItems(parts, order) {
  const items = [];
  const byFile = /* @__PURE__ */ new Map();
  for (const part of parts) {
    if (part.result.kind === "already" && parts.some((other) => other !== part && other.file === part.file)) continue;
    if (part.result.kind === "edit") {
      const known = byFile.get(part.file);
      if (known && known.result.kind === "edit") {
        known.result = { kind: "edit", splices: [...known.result.splices, ...part.result.splices] };
        continue;
      }
      const item = { id: part.id, group: part.group, file: part.file, label: part.label, create: part.create, result: part.result };
      byFile.set(part.file, item);
      items.push(item);
    } else {
      items.push({ id: part.id, group: part.group, file: part.file, label: part.label, result: part.result });
    }
  }
  return items.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
}
var ORDER = ["config-file", "root-hook", "bg-handler", "ios-entitlements", "ios-info-plist", "ios-pbxproj", "ios-appdelegate", "ios-podfile", "android-manifest", "gradle-root", "gradle-app"];
var INFO_SNIPPET = [`<key>${BG_MODES_KEY}</key>`, "<array>", `	<string>${BG_MODE}</string>`, "</array>"].join("\n");
var ENTITLEMENTS_KEY_SNIPPET = [`<key>${APS_KEY}</key>`, `<string>${APS_VALUE}</string>`].join("\n");
function planIos(io, root, firebaseMajor, emptyDict = false) {
  const iosDir = io.path.join(root, "ios");
  const entries = listDir(io, iosDir);
  const appName = findAppName(io, root, entries);
  const rel5 = (file) => relative(io, root, file);
  const parts = [];
  const pbxproj = appName ? io.path.join(iosDir, `${appName}.xcodeproj`, "project.pbxproj") : null;
  const infoFile = appName ? io.path.join(iosDir, appName, "Info.plist") : null;
  const delegateFile = findAppDelegate(io, iosDir, entries, appName);
  const podfile = io.path.join(iosDir, "Podfile");
  const pushSnippet = appName ? entitlementsSnippet(appName) : "In Xcode: add the Push Notifications capability and the Remote notifications background mode to your app target.";
  const pbxText = pbxproj ? readUtf8(io, pbxproj, MAX_PROJECT_FILE_BYTES) : { why: "was not found" };
  const infoText = infoFile && isFile(io, infoFile) ? readUtf8(io, infoFile) : { why: "was not found" };
  const pushParts = [];
  let entitlementsFile = null;
  let pbxEdit = null;
  if (!appName || !pbxproj || !("text" in pbxText)) {
    const label = pbxproj ? rel5(pbxproj) : "ios/<App>.xcodeproj/project.pbxproj";
    pushParts.push({ id: "ios-pbxproj", group: "ios-push", file: pbxproj ?? iosDir, label, result: manual10(label, `the Xcode project ${"why" in pbxText ? pbxText.why : "cannot be read"}`, pushSnippet), snippet: pushSnippet });
  } else {
    const link = planEntitlementsLink(pbxText.text, appName, rel5(pbxproj));
    pbxEdit = link.kind === "edit" ? { kind: "edit", splices: link.splices } : link.kind === "already" ? { kind: "already", why: link.why } : link;
    pushParts.push({ id: "ios-pbxproj", group: "ios-push", file: pbxproj, label: rel5(pbxproj), result: pbxEdit, snippet: pushSnippet });
    if (link.kind !== "manual") {
      entitlementsFile = io.path.join(iosDir, ...link.entitlements.split("/"));
      const existing = isFile(io, entitlementsFile) ? readUtf8(io, entitlementsFile) : null;
      const label = rel5(entitlementsFile);
      if (existing && !("text" in existing)) {
        pushParts.push({ id: "ios-entitlements", group: "ios-push", file: entitlementsFile, label, result: manual10(label, `it ${existing.why}`, ENTITLEMENTS_KEY_SNIPPET), snippet: ENTITLEMENTS_KEY_SNIPPET });
      } else {
        const plan = planEntitlements(existing ? existing.text : null, label, false, { emptyDict });
        pushParts.push({ id: "ios-entitlements", group: "ios-push", file: entitlementsFile, label, create: plan.create, result: plan.result, snippet: ENTITLEMENTS_KEY_SNIPPET });
      }
    }
  }
  const infoLabel = infoFile ? rel5(infoFile) : "ios/<App>/Info.plist";
  pushParts.push({
    id: "ios-info-plist",
    group: "ios-push",
    file: infoFile ?? iosDir,
    label: infoLabel,
    result: "text" in infoText ? planInfoPlist(infoText.text, infoLabel) : manual10(infoLabel, `it ${infoText.why}`, INFO_SNIPPET),
    snippet: INFO_SNIPPET
  });
  parts.push(...allOrNone(pushParts));
  if (firebaseMajor === null) return { parts, pods: false };
  const firebaseParts = [];
  const plistPresent = Boolean(appName) && isFile(io, io.path.join(iosDir, appName ?? "", GOOGLE_PLIST));
  const delegateLabel = delegateFile ? rel5(delegateFile) : "ios/<App>/AppDelegate.swift";
  const delegateRead = delegateFile ? readUtf8(io, delegateFile) : null;
  const language = delegateFile ? languageOf(delegateFile) : null;
  const delegateSnippet = snippetFor3(language ?? "swift");
  firebaseParts.push({
    id: "ios-appdelegate",
    group: "ios-firebase",
    file: delegateFile ?? iosDir,
    label: delegateLabel,
    result: delegateRead && "text" in delegateRead ? planAppDelegate(delegateRead.text, delegateLabel) : manual10(delegateLabel, delegateRead ? `it ${delegateRead.why}` : "was not found", delegateSnippet),
    snippet: delegateSnippet
  });
  if (pbxproj && "text" in pbxText && appName) {
    const linkLabel = rel5(pbxproj);
    firebaseParts.push({
      id: "ios-pbxproj-plist",
      group: "ios-firebase",
      file: pbxproj,
      label: linkLabel,
      result: planGoogleServiceLink(pbxText.text, { appName, file: linkLabel, present: plistPresent }),
      snippet: plistSnippet(appName)
    });
  }
  const resolved = allOrNone(firebaseParts);
  parts.push(...resolved);
  const podfileLabel = rel5(podfile);
  const podfileRead = isFile(io, podfile) ? readUtf8(io, podfile) : null;
  const hasPodfile = Boolean(podfileRead && "text" in podfileRead);
  parts.push({
    id: "ios-podfile",
    file: podfile,
    label: podfileLabel,
    result: podfileRead && "text" in podfileRead ? planPodfile(podfileRead.text, podfileLabel, firebaseMajor) : manual10(podfileLabel, podfileRead ? `it ${podfileRead.why}` : "was not found", "use_frameworks! :linkage => :dynamic"),
    snippet: "use_frameworks! :linkage => :dynamic"
  });
  return { parts, pods: hasPodfile };
}
function planAndroid(io, root) {
  const androidDir = io.path.join(root, "android");
  const rel5 = (file) => relative(io, root, file);
  const parts = [];
  const manifest = io.path.join(androidDir, "app", "src", "main", "AndroidManifest.xml");
  const manifestRead = isFile(io, manifest) ? readUtf8(io, manifest) : null;
  const manifestLabel = rel5(manifest);
  parts.push({
    id: "android-manifest",
    file: manifest,
    label: manifestLabel,
    result: manifestRead && "text" in manifestRead ? planManifest(manifestRead.text, manifestLabel) : manual10(manifestLabel, manifestRead ? `it ${manifestRead.why}` : "was not found", '<uses-permission android:name="android.permission.POST_NOTIFICATIONS"/>'),
    snippet: '<uses-permission android:name="android.permission.POST_NOTIFICATIONS"/>'
  });
  const rootGradle = findGradle(io, androidDir);
  const appGradle = findGradle(io, io.path.join(androidDir, "app"));
  const rootRead = rootGradle ? readUtf8(io, rootGradle) : null;
  const appRead = appGradle ? readUtf8(io, appGradle) : null;
  if (rootGradle && appGradle && rootRead && "text" in rootRead && appRead && "text" in appRead) {
    const gradle = planGradle({ text: rootRead.text, file: rel5(rootGradle) }, { text: appRead.text, file: rel5(appGradle) });
    parts.push(
      { id: "gradle-root", group: "gradle", file: rootGradle, label: rel5(rootGradle), result: gradle.root, snippet: "" },
      { id: "gradle-app", group: "gradle", file: appGradle, label: rel5(appGradle), result: gradle.app, snippet: "" }
    );
  } else {
    const snippet = 'classpath("com.google.gms:google-services:4.5.0") in android/build.gradle, and the plugin at the end of android/app/build.gradle';
    const label = "android/build.gradle and android/app/build.gradle";
    parts.push({ id: "gradle-root", group: "gradle", file: androidDir, label, result: manual10(label, "a Gradle file was not found or cannot be read", snippet), snippet });
  }
  return parts;
}

// src/bare/index.ts
registerUndoHandler(pbxprojUndoHandler);
registerUndoHandler(legacyUndoHandler);
async function planBare(ctx) {
  const { io, options, detection, key, probe, givenKey } = ctx;
  const root = detection.root;
  const say = (text) => {
    if (!probe) io.out(text);
  };
  const plan = { items: [], manual: [], installs: [], checks: [] };
  const rn = detection.reactNative;
  if (!rn) {
    plan.manual.push({ id: "react-native-version", label: "package.json", line: "The wizard could not tell the React Native version. Run your package manager install so that react-native is in node_modules, then run the wizard again." });
    return plan;
  }
  const deps = allDependencies(detection.pkg);
  const install = planBareInstall({ io, root, manager: detection.packageManager, reactNative: rn, deps });
  if ("unsupported" in install) {
    plan.manual.push({ id: "react-native-version", label: "package.json", line: install.unsupported });
    return plan;
  }
  plan.manual.push(...install.manual);
  plan.checks.push(...install.checks);
  const step = bareInstallStep(io, root, install);
  if (step) plan.installs.push(step);
  const parts = [];
  const codeItems = [];
  if (options.skipCode) {
    say("      Render this once at the root of the app, inside your auth provider. The key is not saved anywhere:\n\n");
    say(`${hookSnippet(key).split("\n").map((l) => l ? `        ${l}` : l).join("\n")}

`);
  } else {
    const cfg = planConfigFile(io, root, { rootComponent: detection.rootComponent, key, probe, givenKey });
    if (cfg.differs) (plan.notes ??= []).push(differentKeyNote(cfg.rel));
    const rootPlan = planRootComponent(io, root, "bare", { configFile: cfg.file });
    const background = planIndexBackground(io, root);
    codeItems.push(
      { id: "config-file", file: cfg.file, label: cfg.rel, create: cfg.create, result: cfg.result },
      { id: "root-hook", file: rootPlan.file ?? io.path.join(root, rootPlan.rel), label: rootPlan.rel, result: rootPlan.result },
      { id: "bg-handler", file: background.file ?? io.path.join(root, background.rel), label: background.rel, result: background.result }
    );
    plan.checks.push(...rootPlan.checks);
    for (const note of rootPlan.notes) say(`      ${note}
`);
  }
  const hasIos = isDir(io, io.path.join(root, "ios"));
  const hasAndroid = isDir(io, io.path.join(root, "android"));
  let pods = false;
  if (hasIos) {
    const ios = planIos(io, root, install.firebaseMajor);
    parts.push(...ios.parts);
    pods = ios.pods;
  } else say("      There is no ios/ folder: the iOS steps are left to you.\n");
  if (hasAndroid) parts.push(...planAndroid(io, root));
  else say("      There is no android/ folder: the Android steps are left to you.\n");
  const native = toItems(parts, ORDER);
  plan.checks.push(...legacyChecks([...codeItems, ...native]));
  plan.items.push(...codeItems);
  if (options.skipNative) {
    const pending2 = native.filter((item) => item.result.kind !== "already");
    if (pending2.length > 0) {
      plan.manual.push({
        id: "skip-native",
        label: "native files",
        line: `--skip-native left these native files as they are, and the app does not register devices until they are changed: ${pending2.map((item) => item.label ?? item.id).join(", ")}. Run the wizard again without --skip-native.`
      });
    }
  } else {
    plan.items.push(...native);
    if (hasIos && pods) {
      const podsIo = io;
      plan.after = async () => {
        const outcome = await offerPodInstall(podsIo, { root, pods: options.pods, yes: options.yes });
        const lock = outcome.status === "ran" ? podLockCheck(podsIo, root) : null;
        return { late: [], manual: outcome.manual ? [outcome.manual] : [], checks: lock ? [lock] : [] };
      };
    }
  }
  return plan;
}

// src/expo/install.ts
var EXPO_PACKAGES = ["expo-notifications", "expo-constants", "expo-device", "expo-application", "expo-localization", "expo-secure-store"];
var INSTALL_ARGS = ["expo", "install", PLUGIN, ...EXPO_PACKAGES];
var WANTED_PACKAGES = [PLUGIN, ...EXPO_PACKAGES];
var CODE_CONFIGS = ["app.config.js", "app.config.ts", "app.config.mjs", "app.config.cjs"];
var installCommand = () => `npx ${INSTALL_ARGS.join(" ")}`;
var missingPackages = (deps) => WANTED_PACKAGES.filter((name) => !deps[name]);
var parseJson2 = (text) => JSON.parse(String(text).replace(/^﻿/, ""));
var sameBytes = (a, b) => Buffer.compare(Buffer.from(a), Buffer.from(b)) === 0;
var reasonOf2 = (error) => String(error?.code ?? error?.message ?? error);
var modeDigits = (mode) => (mode & 511).toString(8).padStart(3, "0");
function listedPlugins(text) {
  let json;
  try {
    json = parseJson2(text);
  } catch {
    try {
      json = parseJson2(relaxedJson(text));
    } catch {
      return null;
    }
  }
  if (json === null || typeof json !== "object" || Array.isArray(json)) return [];
  const root = json;
  const target = root.expo && typeof root.expo === "object" && !Array.isArray(root.expo) ? root.expo : root;
  return Array.isArray(target.plugins) ? target.plugins : [];
}
var looseText = (bytes) => typeof bytes === "string" ? bytes : Buffer.from(bytes).toString("utf8");
function pluginsAdded(beforeBytes, afterBytes) {
  const after = listedPlugins(looseText(afterBytes));
  if (!after) return [];
  const beforeText = looseText(beforeBytes);
  const before = listedPlugins(beforeText);
  const known = (entry) => before ? before.some((old) => JSON.stringify(old) === JSON.stringify(entry)) : beforeText.includes(JSON.stringify(entry)) || beforeText.includes(`'${entry}'`);
  return [...new Set(after.filter((entry) => typeof entry === "string" && !known(entry)))];
}
function fileFacts(io, file) {
  const facts = { link: null, target: null, mode: null };
  try {
    if (io.fs.lstatSync(file).isSymbolicLink() && io.fs.readlinkSync) {
      facts.link = io.fs.readlinkSync(file);
      facts.target = io.path.resolve(io.path.dirname(file), facts.link);
    }
    facts.mode = io.fs.statSync(file).mode & 4095;
  } catch {
  }
  return facts;
}
var readOrNull = (io, file) => {
  try {
    return io.fs.readFileSync(file);
  } catch {
    return null;
  }
};
function snapshotJsonConfigs(io, cwd) {
  const folder = listDir(io, cwd);
  const found = [];
  for (const wanted of ["app.config.json", "app.json"]) {
    const name = findFile(folder, [wanted]);
    if (!name) continue;
    const file = io.path.join(cwd, name);
    const bytes = readOrNull(io, file);
    if (bytes) found.push({ name, file, bytes, ...fileFacts(io, file) });
  }
  return found;
}
function restoreJsonConfigs(snapshots, io) {
  const rewritten = [];
  const { fs } = io;
  for (const snap of snapshots) {
    const now = readOrNull(io, snap.file);
    let facts = fileFacts(io, snap.file);
    const linkLost = snap.link !== null && facts.link !== snap.link;
    const bytesChanged = now === null || !sameBytes(now, snap.bytes);
    const modeChanged = snap.mode !== null && facts.mode !== null && facts.mode !== snap.mode;
    if (!linkLost && !bytesChanged && !modeChanged) continue;
    const item = { name: snap.name, added: now === null ? [] : pluginsAdded(snap.bytes, now), gone: now === null, link: snap.link, mode: snap.mode, problems: [] };
    if (linkLost && snap.target && snap.link) {
      const target = readOrNull(io, snap.target);
      if (target === null || !sameBytes(target, snap.bytes)) fs.writeFileSync(snap.target, snap.bytes);
      const spare = `${snap.file}.espresso-${io.pid}.tmp`;
      try {
        if (!fs.symlinkSync) throw new Error("no symbolic links here");
        fs.symlinkSync(snap.link, spare);
        fs.renameSync(spare, snap.file);
      } catch (error) {
        try {
          fs.unlinkSync(spare);
        } catch {
        }
        item.problems.push({ kind: "link", reason: reasonOf2(error) });
        if (facts.link !== null) fs.unlinkSync(snap.file);
        fs.writeFileSync(snap.file, snap.bytes);
      }
    } else if (bytesChanged) {
      fs.writeFileSync(snap.file, snap.bytes);
    }
    facts = fileFacts(io, snap.file);
    if (snap.mode !== null && facts.mode !== null && facts.mode !== snap.mode) {
      try {
        fs.chmodSync(snap.file, snap.mode);
      } catch (error) {
        item.problems.push({ kind: "mode", reason: reasonOf2(error), now: facts.mode });
      }
    }
    rewritten.push(item);
  }
  return rewritten;
}
function startInstall(io, root) {
  return new Promise((resolve) => {
    let child;
    try {
      const invocation = invoke("npx", INSTALL_ARGS, io.platform, io.env);
      child = io.spawn(invocation.file, invocation.args, { cwd: root, ...invocation.env ? { env: invocation.env } : {}, shell: false, windowsHide: true, stdio: "inherit" });
    } catch (error) {
      resolve(error instanceof Error ? error : new Error(String(error)));
      return;
    }
    child.on("error", (error) => resolve(error));
    child.on("close", (code) => resolve(code ?? 1));
  });
}
function stillMissing(io, root) {
  try {
    const now = parseJson2(io.fs.readFileSync(io.path.join(root, "package.json")).toString("utf8"));
    const listed = { ...now.devDependencies ?? {}, ...now.dependencies ?? {} };
    return WANTED_PACKAGES.filter((name) => !listed[name]);
  } catch {
    return null;
  }
}
async function runExpoInstall(io, root) {
  const command = installCommand();
  const manual13 = [];
  const checks = [];
  const expoAdded = /* @__PURE__ */ new Map();
  io.out(`      Running: ${command}
`);
  const snapshots = snapshotJsonConfigs(io, root);
  let code = await startInstall(io, root);
  if (typeof code === "number" && code !== 0) {
    const left = stillMissing(io, root);
    const codeConfig = findFile(listDir(io, root), CODE_CONFIGS);
    if (left && left.length === 0 && !codeConfig) {
      io.out(
        `      \`expo install\` exited with code ${code} after the packages were installed. With npm this happens when it moves react or react-native to the versions of your Expo SDK: the CLI is moved while it runs and cannot add the config plugins. Running it again (the same command):
`
      );
      code = await startInstall(io, root);
    }
  }
  for (const rewritten of restoreJsonConfigs(snapshots, io)) {
    const name = rewritten.name;
    if (rewritten.gone && rewritten.problems.length === 0) {
      io.out(`      ${name} was gone after \`expo install\`. The wizard put it back as you wrote it; step 3 adds the plugins as text.
`);
    } else if (rewritten.problems.length === 0) {
      io.out(`      Expo rewrote ${name} on its own (it drops comments and changes line endings and numbers). The wizard put your file back as you wrote it; step 3 adds the plugins as text.
`);
    } else {
      const said = rewritten.problems.map(
        (problem) => problem.kind === "link" ? `${name} was a link to ${rewritten.link} and is a regular file now (the wizard could not make the link again: ${problem.reason}); its content is the one you wrote, and ${rewritten.link} was not changed` : `the permissions of ${name} are ${modeDigits(problem.now ?? 0)} instead of ${modeDigits(rewritten.mode ?? 0)} (the wizard could not set them back: ${problem.reason})`
      );
      io.out(`      Expo rewrote ${name} on its own. The wizard put the bytes back, but not everything: ${said.join("; ")}. Step 3 adds the plugins as text.
`);
      for (const problem of rewritten.problems) {
        if (problem.kind === "link") {
          manual13.push({
            id: `link-${name}`,
            label: name,
            line: `${name} is a regular file now, not the link to ${rewritten.link} it was (the wizard could not make the link again: ${problem.reason}): the plugins go into ${name}; to keep the link, add them to ${rewritten.link} too and make the link again`
          });
        } else {
          checks.push(`Check the permissions of ${name}: they are ${modeDigits(problem.now ?? 0)} and were ${modeDigits(rewritten.mode ?? 0)}, and the wizard could not set them back.`);
        }
      }
    }
    expoAdded.set(name, rewritten.added);
  }
  if (code !== 0) {
    const left = code instanceof Error ? null : stillMissing(io, root);
    if (left && left.length === 0) {
      io.err(
        `[espresso-notify] \`expo install\` exited with code ${code}, but every package is in package.json now. It does this when it cannot add the plugin to a config that is code (app.config.js / app.config.ts); the wizard goes on.
`
      );
    } else {
      const message = `[espresso-notify] The install did not finish${code instanceof Error ? ` (${code.message})` : ` (exit code ${code})`}. Run it yourself from the project folder, then run the wizard again:
  ${command}`;
      io.err(`${message}
`);
      return { ok: false, stop: message, expoAdded, manual: manual13, checks };
    }
  }
  return { ok: true, stop: null, expoAdded, manual: manual13, checks };
}

// src/expo/json-set.ts
var parseBody = (body) => JSON.parse(body);
var lastLine2 = (space) => space.slice(space.lastIndexOf("\n") + 1);
function valueText(value, indent, unit, eol, multi) {
  if (typeof value === "string") return JSON.stringify(value);
  const entries = Object.entries(value);
  if (!multi) return `{ ${entries.map(([k, v]) => `${JSON.stringify(k)}: ${valueText(v, indent, unit, eol, false)}`).join(", ")} }`;
  const inner = `${indent}${unit}`;
  return `{${eol}${entries.map(([k, v]) => `${inner}${JSON.stringify(k)}: ${valueText(v, inner, unit, eol, true)}`).join(`,${eol}`)}${eol}${indent}}`;
}
function nest(path, value) {
  return path.length === 0 ? value : { [path[0]]: nest(path.slice(1), value) };
}
function setJsonValue(text, set) {
  const bom = text.startsWith("\uFEFF") ? "\uFEFF" : "";
  const body = text.slice(bom.length);
  let expected;
  let root;
  try {
    expected = parseBody(body);
    root = scanJson(body);
  } catch {
    return { problem: "is not valid JSON" };
  }
  if (expected === null || typeof expected !== "object" || Array.isArray(expected)) return { problem: "does not hold a JSON object" };
  const only = (node2, key2) => node2.members.filter((member) => member.key === key2);
  const wrappers = only(root, "expo");
  if (wrappers.length > 1) return { problem: 'writes the key "expo" twice' };
  const rootObject = expected;
  const wrapped = wrappers.length === 1 && rootObject.expo !== null && typeof rootObject.expo === "object" && !Array.isArray(rootObject.expo);
  if (wrappers.length === 1 && rootObject.expo !== null && !wrapped) return { problem: 'has an "expo" that is not an object' };
  let value = wrapped ? rootObject.expo : rootObject;
  let node = wrapped ? wrappers[0].value : root;
  let depth = 0;
  for (; depth < set.path.length; depth += 1) {
    const key2 = set.path[depth];
    const found = only(node, key2);
    if (found.length > 1) return { problem: `writes the key "${key2}" twice` };
    if (found.length === 0) break;
    const last = depth === set.path.length - 1;
    if (last) return { already: true };
    const next = value[key2];
    if (next === null || typeof next !== "object" || Array.isArray(next)) return { problem: `has a "${key2}" that is not an object` };
    value = next;
    node = found[0].value;
  }
  const eol = detectEol(body);
  const unit = jsonStyle(text).indent;
  const key = set.path[depth];
  const fresh = nest(set.path.slice(depth + 1), set.value);
  let at;
  let insertion;
  if (node.members.length > 0) {
    const last = node.members[node.members.length - 1];
    const lead = body.slice(last.from, last.keyStart);
    const indent = lastLine2(lead);
    const multi = lead.includes("\n");
    at = last.value.end;
    insertion = `,${multi ? eol + indent : lead}${JSON.stringify(key)}${last.between}${valueText(fresh, indent, unit, eol, multi)}`;
  } else {
    const inside = body.slice(node.start + 1, node.end - 1);
    const multi = inside.includes("\n");
    const indent = lastLine2(inside) + unit;
    at = node.start + 1;
    insertion = multi ? `${eol}${indent}${JSON.stringify(key)}: ${valueText(fresh, indent, unit, eol, true)}` : `${JSON.stringify(key)}: ${valueText(fresh, indent, unit, eol, false)}`;
  }
  value[key] = fresh;
  const result = body.slice(0, at) + insertion + body.slice(at);
  try {
    if (JSON.stringify(JSON.parse(result)) !== JSON.stringify(expected)) throw new Error("differs");
  } catch {
    return { problem: "has a layout the wizard cannot extend without risking a change to your values" };
  }
  return { text: bom + result };
}
function hasJsonValue(text, path) {
  try {
    const json = parseBody(text.replace(/^﻿/, ""));
    if (json === null || typeof json !== "object" || Array.isArray(json)) return false;
    let current = json.expo !== null && typeof json.expo === "object" && !Array.isArray(json.expo) ? json.expo : json;
    for (const key of path) {
      if (current === null || typeof current !== "object" || Array.isArray(current) || !(key in current)) return false;
      current = current[key];
    }
    return current !== void 0 && current !== null && current !== "";
  } catch {
    return false;
  }
}
function jsonString(text, path) {
  try {
    const json = parseBody(text.replace(/^﻿/, ""));
    if (json === null || typeof json !== "object" || Array.isArray(json)) return void 0;
    let current = json.expo !== null && typeof json.expo === "object" && !Array.isArray(json.expo) ? json.expo : json;
    for (const key of path) {
      if (current === null || typeof current !== "object" || Array.isArray(current)) return void 0;
      current = current[key];
    }
    return typeof current === "string" ? current : void 0;
  } catch {
    return void 0;
  }
}
var EditChain = class {
  constructor(original) {
    this.original = original;
    this.current = original;
  }
  pieces = [];
  current;
  get text() {
    return this.current;
  }
  /** Replaces the current text by `next`, which is `current` with one piece of text inserted. */
  accept(next, why) {
    void why;
    const before = this.current;
    let head = 0;
    const limit = Math.min(before.length, next.length);
    while (head < limit && before[head] === next[head]) head += 1;
    let tail = 0;
    while (tail < limit - head && before[before.length - 1 - tail] === next[next.length - 1 - tail]) tail += 1;
    const inserted = next.slice(head, next.length - tail);
    let shift = 0;
    let index = this.pieces.length;
    let merged = false;
    for (let i = 0; i < this.pieces.length; i += 1) {
      const piece = this.pieces[i];
      const start2 = piece.at + shift;
      if (head <= start2) {
        index = i;
        break;
      }
      if (head <= start2 + piece.text.length) {
        piece.text = piece.text.slice(0, head - start2) + inserted + piece.text.slice(head - start2);
        merged = true;
        break;
      }
      shift += piece.text.length;
    }
    if (!merged) this.pieces.splice(index, 0, { at: head - shift, text: inserted });
    this.current = next;
  }
  /** The insertions as splices of the original bytes. */
  splices(why) {
    return this.pieces.map((piece) => ({ start: byteOffset(this.original, piece.at), end: byteOffset(this.original, piece.at), text: piece.text, why }));
  }
};

// src/expo/app-identity.ts
var EAS_INIT_ARGS = ["eas-cli@latest", "init"];
var EAS_INIT_COMMAND2 = `npx ${EAS_INIT_ARGS.join(" ")}`;
var ANDROID_FILE = "google-services.json";
var IOS_FILE2 = "GoogleService-Info.plist";
var BUNDLE_ID = /^[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+$/;
var ANDROID_PACKAGE = /^[A-Za-z][A-Za-z0-9_]*(?:\.[A-Za-z][A-Za-z0-9_]*)+$/;
var nameOf2 = (io, root, file) => io.path.relative(root, file).split(io.path.sep).join("/");
function credentialFile(io, root, wanted, pointedTo) {
  const candidates2 = [];
  if (pointedTo) candidates2.push(io.path.resolve(root, pointedTo));
  const entry = findFile(listDir(io, root), [wanted.toLowerCase()]);
  if (entry) candidates2.push(io.path.join(root, entry));
  for (const file of candidates2) {
    try {
      if (io.fs.statSync(file).isFile()) return file;
    } catch {
    }
  }
  return null;
}
function androidPackages(text) {
  try {
    const json = JSON.parse(text.replace(/^﻿/, ""));
    return (json.client ?? []).map((c) => c.client_info?.android_client_info?.package_name).filter((n) => typeof n === "string");
  } catch {
    return [];
  }
}
function plistBundleId(text) {
  return /<key>BUNDLE_ID<\/key>\s*<string>([^<]*)<\/string>/.exec(text)?.[1];
}
async function askValue(io, question, valid, what) {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const typed = (await io.ask(question)).trim();
    if (typed === "") return null;
    if (valid.test(typed)) return typed;
    io.out(`      "${typed.slice(0, 80)}" is not a valid ${what}. Try again, or press Enter to skip.
`);
  }
  return null;
}
async function planIdentity(input) {
  const { io, root, json, dynamic } = input;
  const plan = { sets: [], manual: [], checks: [], lines: [], offerEas: false, missing: false };
  if (!json) {
    if (dynamic) plan.lines.push(`      Make sure ${dynamic} sets extra.eas.projectId. If it does not, run: eas init`);
    return plan;
  }
  const { name, text } = json;
  const typed = {};
  const identity = [
    { path: ["ios", "bundleIdentifier"], label: "ios.bundleIdentifier", question: "      iOS bundle identifier of your app (for example com.example.app, Enter to skip): ", valid: BUNDLE_ID, what: "bundle identifier" },
    { path: ["android", "package"], label: "android.package", question: "      Android application id of your app (for example com.example.app, Enter to skip): ", valid: ANDROID_PACKAGE, what: "application id" }
  ];
  for (const item of identity) {
    if (hasJsonValue(text, item.path)) continue;
    const manual13 = () => {
      plan.manual.push({ id: `expo-set-${item.path.join("-")}`, label: item.label, line: `set ${item.label} in ${name} to the identifier of your app (for example "com.example.app"); the wizard never invents it` });
    };
    plan.missing = true;
    if (!input.ask) {
      manual13();
      continue;
    }
    const value = await askValue(io, item.question, item.valid, item.what);
    if (value === null) {
      manual13();
      continue;
    }
    typed[item.label] = value;
    plan.sets.push({ path: item.path, value, label: item.label });
  }
  if (!hasJsonValue(text, ["extra", "eas", "projectId"])) {
    plan.missing = true;
    if (input.ask) plan.offerEas = true;
    else plan.manual.push({ id: "eas-init", label: "EAS project", line: `run \`${EAS_INIT_COMMAND2}\` in this folder: it creates the EAS project and writes extra.eas.projectId` });
  }
  const identityOf = (label, path) => typed[label] ?? jsonString(text, path);
  const android = credentialFile(io, root, ANDROID_FILE, jsonString(text, ["android", "googleServicesFile"]));
  if (android) {
    if (!hasJsonValue(text, ["android", "googleServicesFile"])) plan.sets.push({ path: ["android", "googleServicesFile"], value: `./${nameOf2(io, root, android)}`, label: "android.googleServicesFile" });
    const wanted = identityOf("android.package", ["android", "package"]);
    const packages = androidPackages(io.fs.readFileSync(android).toString("utf8"));
    if (wanted && packages.length > 0 && !packages.includes(wanted)) {
      plan.checks.push(`Check ${nameOf2(io, root, android)}: its package_name (${packages.join(", ")}) is not the android.package of the app (${wanted}). The wizard did not change the file.`);
    }
  }
  const ios = credentialFile(io, root, IOS_FILE2, jsonString(text, ["ios", "googleServicesFile"]));
  if (ios) {
    if (!hasJsonValue(text, ["ios", "googleServicesFile"])) plan.sets.push({ path: ["ios", "googleServicesFile"], value: `./${nameOf2(io, root, ios)}`, label: "ios.googleServicesFile" });
    const wanted = identityOf("ios.bundleIdentifier", ["ios", "bundleIdentifier"]);
    const bundle = plistBundleId(io.fs.readFileSync(ios).toString("utf8"));
    if (wanted && bundle && bundle !== wanted) {
      plan.checks.push(`Check ${nameOf2(io, root, ios)}: its BUNDLE_ID (${bundle}) is not the ios.bundleIdentifier of the app (${wanted}). The wizard did not change the file.`);
    }
  }
  return plan;
}
function runEasInit(io, root, config) {
  const snapshots = snapshotJsonConfigs(io, root);
  const before = config ? snapshots.find((s) => s.name === config)?.bytes.toString("utf8") ?? "" : "";
  return new Promise((resolve) => {
    const finish = (code) => {
      let after = "";
      if (config) {
        try {
          after = io.fs.readFileSync(io.path.join(root, config)).toString("utf8");
        } catch {
          after = "";
        }
      }
      restoreJsonConfigs(snapshots, io);
      const projectId = after ? jsonString(after, ["extra", "eas", "projectId"]) : void 0;
      if (code !== 0 || !projectId) {
        const reason = code instanceof Error ? `could not start (${code.message})` : code !== 0 ? `exited with code ${code}` : "did not write extra.eas.projectId";
        resolve({ ok: false, sets: [], why: `${EAS_INIT_COMMAND2} ${reason}` });
        return;
      }
      const sets = [{ path: ["extra", "eas", "projectId"], value: projectId, label: "extra.eas.projectId" }];
      const owner = jsonString(after, ["owner"]);
      if (owner && !hasJsonValue(before, ["owner"])) sets.push({ path: ["owner"], value: owner, label: "owner" });
      resolve({ ok: true, sets, why: null });
    };
    let child;
    try {
      const invocation = invoke("npx", EAS_INIT_ARGS, io.platform, io.env);
      child = io.spawn(invocation.file, invocation.args, { cwd: root, ...invocation.env ? { env: invocation.env } : {}, shell: false, windowsHide: true, stdio: "inherit" });
    } catch (error) {
      finish(error instanceof Error ? error : new Error(String(error)));
      return;
    }
    child.on("error", (error) => finish(error));
    child.on("close", (code) => finish(code ?? 1));
  });
}

// src/bare/closing-facts.ts
var rel3 = (io, root, file) => io.path.relative(root, file).split(io.path.sep).join("/");
function applicationIds(text) {
  const found = [];
  for (const match of text.matchAll(/^[ \t]*applicationId(?:[ \t]*=[ \t]*|[ \t]+)["']([^"'$]+)["']/gm)) found.push(match[1]);
  return found;
}
function bundleIds(text) {
  const found = [];
  for (const match of text.matchAll(/PRODUCT_BUNDLE_IDENTIFIER\s*=\s*"?([^";\s$]+)"?\s*;/g)) found.push(match[1]);
  return found;
}
function inspectBare(io, root) {
  const facts = { android: null, ios: null, eas: null };
  const androidDir = io.path.join(root, "android");
  if (isDir(io, androidDir)) {
    const file = io.path.join(androidDir, "app", ANDROID_FILE);
    const where = rel3(io, root, file);
    const text = readText(io, file);
    if (text === null) facts.android = { state: "missing", where };
    else {
      const gradle = ["build.gradle", "build.gradle.kts"].map((name) => readText(io, io.path.join(androidDir, "app", name)) ?? "").join("\n");
      const ids = applicationIds(gradle);
      const packages = androidPackages(text);
      facts.android = ids.length === 0 || packages.length === 0 || packages.some((name) => ids.includes(name)) ? { state: "found", where } : { state: "mismatch", where, inFile: packages.join(", "), inApp: ids.join(", ") };
    }
  }
  const iosDir = io.path.join(root, "ios");
  if (isDir(io, iosDir)) {
    const folders = listDir(io, iosDir).filter((entry) => entry.directory && entry.name !== "Pods");
    const app = folders.find((entry) => readText(io, io.path.join(iosDir, entry.name, IOS_FILE2)) !== null);
    if (!app) {
      const guess = folders.find((entry) => !entry.name.endsWith(".xcodeproj") && !entry.name.endsWith(".xcworkspace") && !entry.name.endsWith("Tests"));
      facts.ios = { state: "missing", where: `ios/${guess?.name ?? "<YourApp>"}/${IOS_FILE2}` };
    } else {
      const file = io.path.join(iosDir, app.name, IOS_FILE2);
      const where = rel3(io, root, file);
      const bundle = plistBundleId(readText(io, file) ?? "");
      const project = folders.find((entry) => entry.name.endsWith(".xcodeproj"));
      const ids = project ? bundleIds(readText(io, io.path.join(iosDir, project.name, "project.pbxproj")) ?? "") : [];
      facts.ios = !bundle || ids.length === 0 || ids.includes(bundle) ? { state: "found", where } : { state: "mismatch", where, inFile: bundle, inApp: ids.join(", ") };
    }
  }
  return facts;
}

// src/expo/closing-facts.ts
var rel4 = (io, root, file) => io.path.relative(root, file).split(io.path.sep).join("/");
function stateOf(wanted, present, where) {
  if (!wanted || present.length === 0 || present.includes(wanted)) return { state: "found", where };
  return { state: "mismatch", where, inFile: present.join(", "), inApp: wanted };
}
function inspectExpo(io, root) {
  const folder = listDir(io, root);
  const jsonName = findFile(folder, ["app.config.json", "app.json"]);
  const dynamic = findFile(folder, ["app.config.js", "app.config.ts", "app.config.mjs", "app.config.cjs"]);
  const text = jsonName ? readText(io, io.path.join(root, jsonName)) : null;
  const pointed = (path) => text === null ? void 0 : jsonString(text, path);
  let eas = "missing";
  if (text === null) eas = dynamic ? "unknown" : "missing";
  else if (pointed(["extra", "eas", "projectId"])) eas = "found";
  const facts = { android: null, ios: null, eas };
  const android = credentialFile(io, root, ANDROID_FILE, pointed(["android", "googleServicesFile"]));
  facts.android = android ? stateOf(pointed(["android", "package"]), androidPackages(readText(io, android) ?? ""), rel4(io, root, android)) : { state: "missing", where: ANDROID_FILE };
  const ios = credentialFile(io, root, IOS_FILE2, pointed(["ios", "googleServicesFile"]));
  if (ios) {
    const bundle = plistBundleId(readText(io, ios) ?? "");
    facts.ios = stateOf(pointed(["ios", "bundleIdentifier"]), bundle ? [bundle] : [], rel4(io, root, ios));
  }
  if (expoHasWeb(io, root)) facts.expoWeb = true;
  return facts;
}
function expoHasWeb(io, root) {
  const pkg = readPackage(io, root);
  const deps = { ...pkg?.dependencies, ...pkg?.devDependencies };
  if (deps["react-native-web"] !== void 0) return true;
  const name = findFile(listDir(io, root), ["app.config.json", "app.json", "app.config.js", "app.config.ts", "app.config.mjs", "app.config.cjs"]);
  const text = name ? readText(io, io.path.join(root, name)) : null;
  return text !== null && /["']?platforms["']?\s*:\s*\[[^\]]*["']web["']/.test(text);
}

// src/preflight/git.ts
function gitCheckDisabled(env) {
  return [env.ESPRESSO_NO_GIT_STATUS, env.EXPO_NO_GIT_STATUS].some((value) => value === "1" || value?.toLowerCase() === "true");
}
function findGit(io, appRoot) {
  if (io.platform !== "win32") return "git";
  const same = (a, b) => a.toLowerCase() === b.toLowerCase();
  const root = io.path.resolve(appRoot);
  const pathKey = Object.keys(io.env).find((name) => name.toLowerCase() === "path");
  const entries = (pathKey ? io.env[pathKey] ?? "" : "").split(";");
  for (const raw of entries) {
    const entry = raw.trim().replace(/^"|"$/g, "");
    if (!entry || !io.path.isAbsolute(entry)) continue;
    const dir = io.path.resolve(entry);
    const rel5 = io.path.relative(root, dir);
    if (same(dir, root) || rel5 !== "" && !rel5.startsWith("..") && !io.path.isAbsolute(rel5)) continue;
    for (const name of ["git.exe", "git.com"]) {
      const file = io.path.join(dir, name);
      try {
        if (io.fs.statSync(file).isFile()) return file;
      } catch {
      }
    }
  }
  return null;
}
function capture(io, args, cwd) {
  return new Promise((resolve) => {
    let text = "";
    let done = false;
    const finish = (value) => {
      if (!done) {
        done = true;
        resolve(value);
      }
    };
    const file = findGit(io, cwd);
    if (file === null) {
      finish(null);
      return;
    }
    try {
      const env = io.platform === "win32" ? { ...io.env, NoDefaultCurrentDirectoryInExePath: "1" } : void 0;
      const child = io.spawn(file, args, { cwd, ...env ? { env } : {}, shell: false, windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
      child.stdout?.on("data", (chunk) => text += chunk.toString());
      child.on("error", () => finish(null));
      child.on("close", (code) => finish(code === 0 ? text : null));
    } catch {
      finish(null);
    }
  });
}
function parsePorcelain(output) {
  const fields = output.split("\0");
  const files = [];
  for (let i = 0; i < fields.length; i += 1) {
    const field = fields[i];
    if (field.length < 4) continue;
    files.push(field.slice(3));
    if (field[0] === "R" || field[0] === "C") i += 1;
  }
  return files;
}
async function gitState(io, appRoot) {
  const output = await capture(io, ["--no-optional-locks", "status", "--porcelain=v1", "-z", "--", "."], appRoot);
  if (output === null) return { kind: "no-repo" };
  const files = parsePorcelain(output);
  return files.length === 0 ? { kind: "clean" } : { kind: "dirty", files };
}

// src/preflight/lock.ts
var import_node_crypto6 = require("node:crypto");
function lockFileFor(io, appRoot) {
  const resolved = io.path.resolve(appRoot);
  const key = io.platform === "win32" ? resolved.toLowerCase() : resolved;
  const hash = (0, import_node_crypto6.createHash)("sha256").update(key).digest("hex").slice(0, 16);
  return io.path.join(io.tmpdir(), `espresso-notify-wizard-${hash}.lock`);
}
function ownedByAnother(io, file) {
  try {
    const owner = io.fs.lstatSync(file).uid;
    const me = process.getuid?.();
    return typeof owner === "number" && typeof me === "number" && owner !== me;
  } catch {
    return false;
  }
}
function acquireLock(io, appRoot) {
  const shared = lockFileFor(io, appRoot);
  const candidates2 = [{ name: shared, private: false }];
  if (typeof process.getuid === "function") candidates2.push({ name: shared.replace(/\.lock$/, `-${process.getuid()}.lock`), private: false });
  const home = io.homedir?.();
  if (home) candidates2.push({ name: io.path.join(home, ".cache", "espresso-notify-wizard", io.path.basename(shared)), private: true });
  let file = shared;
  let created = false;
  let usable = false;
  for (const candidate of candidates2) {
    file = candidate.name;
    if (candidate.private && io.fs.mkdirSync) {
      try {
        const dir = io.path.dirname(file);
        io.fs.mkdirSync(dir, { recursive: true });
        io.fs.chmodSync(dir, 448);
      } catch {
        continue;
      }
    }
    try {
      io.fs.writeFileSync(file, Buffer.from(String(io.pid)), { flag: "wx", mode: 384 });
      created = true;
      usable = true;
      break;
    } catch (error) {
      if (error.code !== "EEXIST") {
        if (candidate === candidates2[candidates2.length - 1]) throw error;
        continue;
      }
    }
    if (!ownedByAnother(io, file)) {
      usable = true;
      break;
    }
  }
  if (!usable) return { ok: false, pid: 0 };
  const create = () => {
    try {
      io.fs.writeFileSync(file, Buffer.from(String(io.pid)), { flag: "wx", mode: 384 });
      return true;
    } catch (error) {
      if (error.code === "EEXIST") return false;
      throw error;
    }
  };
  if (!created) {
    let other = NaN;
    try {
      other = parseInt(io.fs.readFileSync(file).toString("utf8").trim(), 10);
    } catch {
    }
    if (Number.isInteger(other) && other > 0 && other !== io.pid && io.isAlive(other)) return { ok: false, pid: other };
    try {
      io.fs.unlinkSync(file);
    } catch {
    }
    if (!create()) return { ok: false, pid: 0 };
  }
  let released = false;
  const stops = [];
  const release = () => {
    if (released) return;
    released = true;
    for (const stop2 of stops) stop2();
    try {
      io.fs.unlinkSync(file);
    } catch {
    }
  };
  stops.push(io.onInterrupt(release), io.onExit(release));
  return { ok: true, release };
}

// src/preflight/index.ts
function canAsk(io, options) {
  return io.isTTY && !isCi(io.env.CI) && !options.yes;
}
var MAX_LISTED = 10;
function listFiles(files) {
  const lines = files.slice(0, MAX_LISTED).map((file) => `  ${file}`);
  if (files.length > MAX_LISTED) lines.push(`  ...and ${files.length - MAX_LISTED} more`);
  return lines;
}
async function preflight(io, options, detection) {
  const askable = canAsk(io, options);
  const lock = options.dryRun ? { ok: true, release: () => void 0 } : acquireLock(io, detection.root);
  if (!lock.ok) {
    io.err(`[espresso-notify] Another run of the wizard is already working on this app${lock.pid ? ` (process ${lock.pid})` : ""}. Wait for it to end, then run again.
`);
    return { ok: false, code: 1 };
  }
  const stop2 = (message) => {
    lock.release();
    for (const line2 of message) io.err(line2.endsWith("\n") ? line2 : `${line2}
`);
    return { ok: false, code: 1 };
  };
  const { conflicting } = detection.push;
  if (conflicting.length > 0 && !options.allowOtherPush) {
    io.out(`This app already uses ${conflicting.join(", ")} for push. Two push libraries in one app fight over the device token and the handlers.
`);
    if (!askable) {
      return stop2([`[espresso-notify] Nothing was changed. To go on anyway, run again with \`--allow-other-push\`.`]);
    }
    if (await io.confirm("Install Espresso Notify next to it anyway?", { defaultYes: false }) !== "yes") {
      return stop2(["[espresso-notify] Cancelled. Nothing was changed."]);
    }
  }
  if (!options.allowDirty && !gitCheckDisabled(io.env) && !options.dryRun) {
    const state = await gitState(io, detection.root);
    if (state.kind === "dirty") {
      io.out("This app has uncommitted changes in git. Commit them first, so the changes of the wizard are easy to review and undo:\n");
      for (const line2 of listFiles(state.files)) io.out(`${line2}
`);
      if (!askable) {
        return stop2(["[espresso-notify] Nothing was changed. Commit or stash your changes, or run again with `--allow-dirty`."]);
      }
      if (await io.confirm("Continue anyway?", { defaultYes: false }) !== "yes") {
        return stop2(["[espresso-notify] Cancelled. Nothing was changed."]);
      }
    } else if (state.kind === "no-repo") {
      io.out("This folder is not in a git repository, so git cannot bring back a file the wizard changes. `--undo` still removes what it inserted.\n");
      if (options.yes) {
        io.out("Going on because of `--yes`.\n");
      } else if (!askable) {
        return stop2(["[espresso-notify] Nothing was changed. Put the app under git, or run again with `--allow-dirty`."]);
      } else if (await io.confirm("Continue without git?", { defaultYes: false }) !== "yes") {
        return stop2(["[espresso-notify] Cancelled. Nothing was changed."]);
      }
    }
  }
  return { ok: true, release: lock.release };
}

// src/js/app-config-plugin.ts
var import_parser3 = __toESM(require_lib());
var line = (stream, text) => ({ stream, text });
var quoted = JSON.stringify(PLUGIN);
function codeOutside(code, blankStrings) {
  const blank = (text) => text.replace(/[^\n]/g, " ");
  let result = "";
  for (let i = 0; i < code.length; ) {
    const c = code[i];
    if (c === "/" && code[i + 1] === "/") {
      let end = code.indexOf("\n", i);
      if (end < 0) end = code.length;
      result += blank(code.slice(i, end));
      i = end;
    } else if (c === "/" && code[i + 1] === "*") {
      const close2 = code.indexOf("*/", i + 2);
      const end = close2 < 0 ? code.length : close2 + 2;
      result += blank(code.slice(i, end));
      i = end;
    } else if (c === '"' || c === "'" || c === "`") {
      let j = i + 1;
      while (j < code.length && code[j] !== c) j += code[j] === "\\" ? 2 : 1;
      const literal = code.slice(i, j + 1);
      result += blankStrings ? c + blank(literal.slice(1, -1)) + (literal.length > 1 ? c : "") : literal;
      i = j + 1;
    } else {
      result += c;
      i += 1;
    }
  }
  return result;
}
function configSpread(code) {
  const bare = codeOutside(code, true);
  if (!/\.\.\.\s*config\b/.test(bare)) return "none";
  const plain = /[{,]\s*\.\.\.\s*config\b(?!\s*[.[(?])/.test(bare);
  const parameter = /\([^()]*\bconfig\b[^()]*\)\s*(?::\s*[^=;{]+?)?=>|\bconfig\s*=>|function\s*\w*\s*\([^()]*\bconfig\b[^()]*\)/.test(bare);
  const setsPlugins = /\bplugins\b/.test(codeOutside(code, false));
  return plain && parameter && !setsPlugins ? "plain" : "unsure";
}
var parseJson3 = (text) => JSON.parse(text.replace(/^﻿/, ""));
function jsonPlugins(text) {
  try {
    const json = parseJson3(text);
    if (json === null || typeof json !== "object" || Array.isArray(json)) return null;
    const target = json.expo ?? json;
    return Array.isArray(target.plugins) ? target.plugins : [];
  } catch {
    return null;
  }
}
var specifierOf2 = (entry) => Array.isArray(entry) ? entry[0] : entry;
function backslashPlugin(plugins, pathModule) {
  if (!Array.isArray(plugins)) return void 0;
  return plugins.find((entry) => isEspressoPlugin(entry, pathModule) && String(specifierOf2(entry)).includes("\\"));
}
function unwrap(node) {
  let current = node;
  while (current && (current.type === "TSAsExpression" || current.type === "TSSatisfiesExpression" || current.type === "TSNonNullExpression" || current.type === "ParenthesizedExpression")) current = current.expression;
  return current;
}
function returnsOf(node, found) {
  if (!node || typeof node !== "object") return;
  if (Array.isArray(node)) {
    for (const child of node) returnsOf(child, found);
    return;
  }
  const n = node;
  if (typeof n.type !== "string") return;
  if (n.type === "ReturnStatement") found.push(n);
  if (n.type === "FunctionDeclaration" || n.type === "FunctionExpression" || n.type === "ArrowFunctionExpression" || n.type === "ClassDeclaration" || n.type === "ClassExpression") return;
  for (const key of Object.keys(n)) if (key !== "loc" && key !== "leadingComments" && key !== "trailingComments" && key !== "innerComments") returnsOf(n[key], found);
}
function exportedObject(program) {
  const declared = /* @__PURE__ */ new Map();
  for (const node of program.body) {
    if (node.type === "VariableDeclaration") {
      for (const d of node.declarations) if (d.id.type === "Identifier") declared.set(d.id.name, d.init);
    } else if (node.type === "FunctionDeclaration" && node.id) declared.set(node.id.name, node);
  }
  let start2 = null;
  for (const node of program.body) {
    if (node.type === "ExportDefaultDeclaration") start2 = node.declaration;
    else if (node.type === "ExpressionStatement" && node.expression.type === "AssignmentExpression") {
      const left = node.expression.left;
      if (left.type === "MemberExpression" && left.object.type === "Identifier" && left.object.name === "module" && left.property.type === "Identifier" && left.property.name === "exports") start2 = node.expression.right;
    }
  }
  let current = unwrap(start2);
  for (let step = 0; step < 8 && current; step += 1) {
    if (current.type === "ObjectExpression") return current;
    if (current.type === "Identifier") {
      current = unwrap(declared.get(current.name));
    } else if (current.type === "ArrowFunctionExpression" || current.type === "FunctionExpression" || current.type === "FunctionDeclaration") {
      const fn = current;
      if (fn.body.type !== "BlockStatement") {
        current = unwrap(fn.body);
      } else {
        const returns = [];
        returnsOf(fn.body.body, returns);
        if (returns.length !== 1) return null;
        current = unwrap(returns[0].argument);
      }
    } else return null;
  }
  return null;
}
var keyName2 = (property) => property.computed ? null : property.key.type === "Identifier" ? property.key.name : property.key.type === "StringLiteral" ? property.key.value : null;
var lineIndent2 = (text, at) => /^[ \t]*/.exec(text.slice(text.lastIndexOf("\n", at - 1) + 1))?.[0] ?? "";
var nextLine2 = (text, at) => {
  const newline = text.indexOf("\n", at);
  return newline < 0 ? null : newline + 1;
};
function restIsBlank2(text, at) {
  const end = text.indexOf("\n", at);
  const rest = text.slice(at, end < 0 ? text.length : end).trim();
  return rest === "" || rest.startsWith("//") || rest.startsWith("/*") && rest.endsWith("*/");
}
var startsItsLine3 = (text, at) => text.slice(text.lastIndexOf("\n", at - 1) + 1, at).trim() === "";
var unitOf3 = (indent) => indent.includes("	") ? "	" : "  ";
function literalPlan(text, rel5, program, platform, pathModule) {
  const root = exportedObject(program);
  if (!root) return { kind: "fallback" };
  const props = (object) => object.properties;
  if (props(root).some((p) => p.type === "SpreadElement")) return { kind: "fallback" };
  const wrapper = props(root).find((p) => p.type === "ObjectProperty" && keyName2(p) === "expo");
  const target = wrapper ? unwrap(wrapper.value) : root;
  if (!target || target.type !== "ObjectExpression") return { kind: "fallback" };
  if (props(target).some((p) => p.type === "SpreadElement")) return { kind: "fallback" };
  const plugins = props(target).find((p) => (p.type === "ObjectProperty" || p.type === "ObjectMethod") && keyName2(p) === "plugins");
  if (plugins && (plugins.type !== "ObjectProperty" || plugins.shorthand || unwrap(plugins.value)?.type !== "ArrayExpression")) return { kind: "fallback" };
  const marks = findBlocks(text, "//");
  const hasMark = marks.blocks.some((b) => b.tag === "config-plugin") || marks.malformed.some((p) => p.tag === "config-plugin");
  const array = plugins && plugins.type === "ObjectProperty" ? unwrap(plugins.value) : null;
  const elements = (array?.elements ?? []).filter((e) => e !== null);
  {
    for (const element2 of elements) {
      const entry = element2.type === "StringLiteral" ? element2.value : element2.type === "ArrayExpression" && element2.elements[0]?.type === "StringLiteral" ? element2.elements[0].value : null;
      if (entry !== null && pluginCounts(entry, platform, pathModule)) return { kind: "already", result: { kind: "already", why: `${rel5} already lists the plugin.` } };
    }
  }
  const first = elements[0];
  const quote2 = (() => {
    for (const e of elements) {
      const literal = e.type === "StringLiteral" ? e : e.type === "ArrayExpression" && e.elements[0]?.type === "StringLiteral" ? e.elements[0] : null;
      if (literal) return text[literal.start ?? 0];
    }
    const named = props(target).find((p) => p.type === "ObjectProperty" && p.value.type === "StringLiteral");
    return named ? text[named.value.start ?? 0] : '"';
  })();
  const spec = (anchor2, indent2, body) => ({ file: rel5, tag: "config-plugin", comment: "//", anchor: anchor2, body, indent: indent2 });
  const element = (indent2) => `${indent2}${quote2}${PLUGIN}${quote2},`;
  const failed = (why) => ({ kind: "manual", why });
  if (array) {
    const open2 = array.start ?? 0;
    if (elements.length === 0) {
      if (!restIsBlank2(text, open2 + 1)) return failed('its "plugins" list is written on one line');
      const anchor3 = nextLine2(text, open2 + 1);
      if (anchor3 === null) return failed('its "plugins" list is written on one line');
      const base2 = lineIndent2(text, open2);
      const indent2 = `${base2}${unitOf3(base2)}`;
      return built(mergeBlock(text, spec(anchor3, indent2, element(indent2))));
    }
    const last = elements[elements.length - 1];
    const lastEnd = last.end ?? 0;
    const after = /^[ \t]*(,)?/.exec(text.slice(lastEnd));
    if (after?.[1]) {
      if (!startsItsLine3(text, last.start ?? 0)) return failed('the last item of its "plugins" list shares its line with another');
      const comma = lastEnd + after[0].length;
      if (!restIsBlank2(text, comma)) return failed('the last item of its "plugins" list shares its line with code');
      const anchor3 = nextLine2(text, comma);
      if (anchor3 === null) return failed('its "plugins" list is written on one line');
      const indent2 = lineIndent2(text, last.start ?? 0);
      return built(mergeBlock(text, spec(anchor3, indent2, element(indent2))));
    }
    const hasNotifications = elements.some((e) => e.type === "StringLiteral" && e.value === "expo-notifications" || e.type === "ArrayExpression" && e.elements[0]?.type === "StringLiteral" && e.elements[0].value === "expo-notifications");
    if (hasNotifications) return failed('the last item of its "plugins" list has no comma after it and expo-notifications, which must come first, is in the list');
    if (!first || !startsItsLine3(text, first.start ?? 0)) return failed('the first item of its "plugins" list shares its line');
    const anchor2 = text.lastIndexOf("\n", (first.start ?? 0) - 1) + 1;
    return built(mergeBlock(text, spec(anchor2, lineIndent2(text, first.start ?? 0), element(lineIndent2(text, first.start ?? 0)))));
  }
  const open = target.start ?? 0;
  if (!restIsBlank2(text, open + 1)) return failed("the object it exports is written on one line");
  const anchor = nextLine2(text, open + 1);
  if (anchor === null) return failed("the object it exports is written on one line");
  const firstProp = props(target)[0];
  const base = lineIndent2(text, open);
  const indent = firstProp ? lineIndent2(text, firstProp.start ?? 0) : `${base}${unitOf3(base)}`;
  const unit = unitOf3(indent);
  return built(mergeBlock(text, spec(anchor, indent, [`${indent}plugins: [`, `${indent}${unit}${quote2}${PLUGIN}${quote2},`, `${indent}],`].join("\n"))));
  function built(result) {
    return { kind: result.kind === "already" ? "already" : "edit", result };
  }
}
function fallbackPlan(input, code, file, before) {
  const { name: dynamic, json, pathModule } = input;
  const lines = [...before.lines];
  const out = (text) => void lines.push(line("out", text));
  const checks = [...before.checks];
  const manualResult = (step) => ({ kind: "manual", why: step, snippet: quoted, file });
  const alreadyResult = (why) => ({ kind: "already", why });
  const staticPlugins = json?.text ? jsonPlugins(json.text) : null;
  const staticListsPlugin = Array.isArray(staticPlugins) && staticPlugins.some((entry) => isEspressoPlugin(entry, pathModule));
  const jsonName = json?.name ?? "";
  const spread = staticListsPlugin ? configSpread(code) : "none";
  {
    if (code.includes(PLUGIN)) {
      out(`      ${dynamic} is code, so the wizard does not edit it. It mentions "${PLUGIN}"; make sure the name is in its "plugins" list.`);
      checks.push(`Check that ${dynamic} lists "${PLUGIN}" in "plugins": the name is in the file, but the wizard cannot tell code from a comment.`);
      return { result: alreadyResult(`${dynamic} mentions the plugin.`), checks, lines };
    }
    if (spread === "plain") {
      out(`      ${jsonName} lists the plugin and ${dynamic} spreads "config" (Expo fills it with ${jsonName}), but the wizard does not run ${dynamic}, so it cannot be sure that the plugin reaches Expo.`);
      checks.push(`Check that ${dynamic} keeps "${PLUGIN}" in the "plugins" it returns: ${jsonName} lists it and ${dynamic} spreads "config", but the wizard does not run the file, so it cannot be sure that the plugin gets through.`);
      return { result: alreadyResult(`${jsonName} lists the plugin.`), checks, lines };
    }
    if (spread === "unsure") {
      out(`      ${jsonName} lists the plugin, but the wizard cannot tell that ${dynamic} keeps it: Expo uses what ${dynamic} returns, and ${dynamic} sets "plugins" or spreads "config" in a way the wizard does not recognise.`);
      checks.push(`Check that ${dynamic} keeps "${PLUGIN}" in the "plugins" it returns: ${jsonName} lists it, but the wizard cannot tell whether ${dynamic} passes it on.`);
      return { result: alreadyResult(`${jsonName} lists the plugin.`), checks, lines };
    }
    if (staticListsPlugin) {
      out(`      ${jsonName} lists the plugin, but Expo uses what ${dynamic} returns, and ${dynamic} does not seem to pass ${jsonName} on (it has no "...config").`);
      out(`      ${dynamic} is code, so the wizard does not edit it. Add this line to its "plugins" list, or return "...config" from it:`);
      out(`        "${PLUGIN}"`);
      return { result: manualResult(`add "${PLUGIN}" to the "plugins" list of ${dynamic}, or spread "...config" in it: Expo uses what ${dynamic} returns, not ${jsonName}`), checks, lines };
    }
    out(`      ${dynamic} found: it is code, so the wizard does not edit it. Add this line to its "plugins" list:`);
    out(`        "${PLUGIN}"`);
    return { result: manualResult(`add "${PLUGIN}" to the "plugins" list of ${dynamic}`), checks, lines };
  }
}
function planCodeConfig(input) {
  const { name, bytes } = input;
  let text = "";
  let parsed = null;
  if (bytes) {
    text = bytes.toString("utf8");
    const strict = Buffer.from(text, "utf8").equals(bytes) && bytes.length <= MAX_SOURCE_BYTES;
    if (strict) {
      try {
        parsed = (0, import_parser3.parse)(text, { sourceType: "unambiguous", plugins: /\.ts$/i.test(name) ? ["typescript"] : ["typescript", "jsx"], errorRecovery: false });
      } catch {
        parsed = null;
      }
    }
  }
  const file = name;
  const pre = backslashPre(input, file);
  if (pre.stop) return { result: pre.stop, checks: pre.checks, lines: pre.lines };
  if (parsed) {
    const literal = literalPlan(text, name, parsed.program, input.platform, input.pathModule);
    if (literal.kind === "edit" || literal.kind === "already") return { result: literal.result, checks: pre.checks, lines: pre.lines };
    if (literal.kind === "manual") {
      return {
        result: { kind: "manual", why: `add "${PLUGIN}" to the "plugins" list of ${name}: ${literal.why}`, snippet: quoted, file },
        checks: pre.checks,
        lines: [...pre.lines, line("out", `      ${name} found: ${literal.why}, so the wizard does not edit it. Add this line to its "plugins" list:`), line("out", `        "${PLUGIN}"`)]
      };
    }
  }
  return fallbackPlan(input, text, file, pre);
}
function backslashPre(input, file) {
  const { json, platform, pathModule } = input;
  const pre = { lines: [], checks: [], stop: null };
  const plugins = json?.text ? jsonPlugins(json.text) : null;
  const entry = backslashPlugin(plugins, pathModule);
  if (entry === void 0 || !json) return pre;
  const spelled = JSON.stringify(specifierOf2(entry));
  if (platform === "win32") {
    pre.lines.push(line("out", `      ${json.name} lists the plugin as ${spelled}, written with "\\": that resolves on Windows, but EAS Build runs on Linux or macOS, where Expo cannot resolve it. Write it as "${PLUGIN}".`));
    pre.checks.push(`Check ${json.name}: the plugin is written with "\\" (${spelled}), and EAS Build (Linux or macOS) needs "${PLUGIN}" with "/".`);
    return pre;
  }
  pre.lines.push(
    line(
      "err",
      `[espresso-notify] ${json.name} lists the plugin as ${spelled}, a path written with "\\". Expo cannot resolve that on macOS and Linux (EAS Build runs there), so the file was left alone. Write it as "${PLUGIN}" (with "/") yourself.`
    )
  );
  pre.stop = { kind: "manual", why: `write the plugin as "${PLUGIN}" (with "/", not "\\") in the "plugins" list of ${json.name}: Expo cannot resolve ${spelled} on macOS and Linux, where EAS Build runs`, snippet: quoted, file };
  return pre;
}

// src/expo/config-plugin.ts
var parseJson4 = (text) => JSON.parse(String(text).replace(/^﻿/, ""));
var quoteAll = (names) => names.map((name) => `"${name}"`).join(", ");
var reasonOf3 = (error) => String(error?.code ?? error?.message ?? error);
function strictUtf8(bytes) {
  const text = bytes.toString("utf8");
  return Buffer.from(text, "utf8").equals(bytes) ? text : null;
}
var specifierOf3 = (entry) => Array.isArray(entry) ? entry[0] : entry;
function backslashPlugin2(plugins, platformPath) {
  if (!Array.isArray(plugins)) return void 0;
  return plugins.find((entry) => isEspressoPlugin(entry, platformPath) && String(specifierOf3(entry)).includes("\\"));
}
function planExpoConfig(input) {
  const { io, root, expoAdded, say } = input;
  const items = [];
  const manual13 = [];
  const checks = [];
  const folder = listDir(io, root);
  const dynamic = findFile(folder, CODE_CONFIGS);
  const jsonConfig = findFile(folder, ["app.config.json", "app.json"]);
  const plan = { items, manual: manual13, checks, file: null, projectId: void 0, unreadable: "", dynamic, jsonConfig, nativeFolders: [] };
  const leaveSets = (name) => {
    for (const set of input.sets ?? []) manual13.push({ id: `expo-set-${set.path.join("-")}`, label: set.label, line: `set ${set.label} to "${set.value}" in ${name}` });
  };
  const nativeFolders = ["ios", "android"].map((name) => findFolder(folder, name)).filter((name) => Boolean(name));
  plan.nativeFolders = nativeFolders;
  const reportBackslash = (file, entry, alsoAdd = []) => {
    const spelled = JSON.stringify(specifierOf3(entry));
    if (io.platform === "win32") {
      say("out", `      ${file} lists the plugin as ${spelled}, written with "\\": that resolves on Windows, but EAS Build runs on Linux or macOS, where Expo cannot resolve it. Write it as "${PLUGIN}".
`);
      checks.push(`Check ${file}: the plugin is written with "\\" (${spelled}), and EAS Build (Linux or macOS) needs "${PLUGIN}" with "/".`);
      return false;
    }
    say(
      "err",
      `[espresso-notify] ${file} lists the plugin as ${spelled}, a path written with "\\". Expo cannot resolve that on macOS and Linux (EAS Build runs there), so the file was left alone. Write it as "${PLUGIN}" (with "/") yourself.
`
    );
    const more = alsoAdd.length > 0 ? ` and add ${alsoAdd.map((name) => `"${name}"`).join(", ")} to the same list` : "";
    manual13.push({
      id: "expo-config",
      label: file,
      line: `write the plugin as "${PLUGIN}" (with "/", not "\\") in the "plugins" list of ${file}${more}: Expo cannot resolve ${spelled} on macOS and Linux, where EAS Build runs`
    });
    return true;
  };
  if (dynamic) {
    let bytes2 = null;
    try {
      bytes2 = io.fs.readFileSync(io.path.join(root, dynamic));
    } catch {
    }
    let json2 = null;
    if (jsonConfig) {
      let text2 = null;
      try {
        text2 = io.fs.readFileSync(io.path.join(root, jsonConfig)).toString("utf8");
      } catch {
      }
      json2 = { name: jsonConfig, text: text2 };
    }
    const outcome = planCodeConfig({ name: dynamic, bytes: bytes2, json: json2, platform: io.platform, pathModule: io.path });
    for (const line2 of outcome.lines) say(line2.stream, `${line2.text}
`);
    checks.push(...outcome.checks);
    plan.file = io.path.join(root, dynamic);
    if (outcome.result.kind === "edit") {
      items.push({ id: "expo-config", file: plan.file, label: dynamic, result: outcome.result, done: `      Added "${PLUGIN}" to the plugins in ${dynamic}.`, would: `      Would add "${PLUGIN}" to the plugins in ${dynamic}.` });
    } else if (outcome.result.kind === "manual") {
      manual13.push({ id: "expo-config", label: dynamic, line: outcome.result.why });
    }
    leaveSets(dynamic);
    return plan;
  }
  if (!jsonConfig) {
    say("err", `[espresso-notify] There is no app.json, app.config.json or app.config.js here. Add the plugin to the Expo config of the app yourself:
  "plugins": ["${PLUGIN}"]
`);
    manual13.push({ id: "expo-config", label: "Expo config", line: `add "${PLUGIN}" to the "plugins" list of the Expo config of the app` });
    leaveSets("the Expo config of the app");
    return plan;
  }
  const configPath = io.path.join(root, jsonConfig);
  plan.file = configPath;
  let bytes;
  try {
    bytes = io.fs.readFileSync(configPath);
  } catch (error) {
    say("err", `[espresso-notify] ${jsonConfig} could not be read (${reasonOf3(error)}). Add "${PLUGIN}" to "plugins" yourself.
`);
    manual13.push({ id: "expo-config", label: jsonConfig, line: `add "${PLUGIN}" to the "plugins" list of ${jsonConfig}` });
    leaveSets(jsonConfig);
    return plan;
  }
  const text = strictUtf8(bytes);
  const fromExpo = (expoAdded.get(jsonConfig) ?? []).filter((name) => !isEspressoPlugin(name, io.path));
  if (text === null) {
    const lines2 = [...fromExpo, PLUGIN];
    plan.unreadable = jsonConfig;
    say("err", `[espresso-notify] ${jsonConfig} is not saved as UTF-8 text (a legacy code page or UTF-16, maybe), so it was left alone. Add ${quoteAll(lines2)} to "plugins" yourself.
`);
    manual13.push({ id: "expo-config", label: jsonConfig, line: `add ${quoteAll(lines2)} to the "plugins" list of ${jsonConfig}` });
    leaveSets(jsonConfig);
    return plan;
  }
  let json;
  try {
    json = parseJson4(text);
  } catch {
    const relaxed = isJson5Like(text);
    plan.unreadable = jsonConfig;
    const reason = relaxed ? `${jsonConfig} has comments or a trailing comma. Expo accepts that, but the wizard reads plain JSON only and would lose the comments if it rewrote the file,` : `${jsonConfig} is not valid JSON,`;
    const lines2 = [...fromExpo, PLUGIN];
    say("err", `[espresso-notify] ${reason} so it was left alone. Add ${quoteAll(lines2)} to "plugins" yourself.
`);
    manual13.push({ id: "expo-config", label: jsonConfig, line: `add ${quoteAll(lines2)} to the "plugins" list of ${jsonConfig}` });
    leaveSets(jsonConfig);
    return plan;
  }
  const plain = json !== null && typeof json === "object" && !Array.isArray(json);
  const root0 = json;
  const target = plain && root0.expo && typeof root0.expo === "object" && !Array.isArray(root0.expo) ? root0.expo : json;
  const extra = plain ? target.extra : void 0;
  plan.projectId = extra?.eas?.projectId;
  const expoIsNotAnObject = plain && root0.expo !== void 0 && root0.expo !== null && target === json;
  const listed = plain && !expoIsNotAnObject && Array.isArray(target.plugins) ? target.plugins : [];
  const fromExpoToAdd = fromExpo.filter((name) => !listed.some((entry) => JSON.stringify(entry) === JSON.stringify(name)));
  const lines = [...fromExpoToAdd, ...listed.some((entry) => isEspressoPlugin(entry, io.path)) ? [] : [PLUGIN]];
  const backslashed = backslashPlugin2(listed, io.path);
  if (backslashed !== void 0 && reportBackslash(jsonConfig, backslashed, fromExpoToAdd)) {
    leaveSets(jsonConfig);
    return plan;
  }
  const sets = input.sets ?? [];
  const setManual = (set) => ({ id: `expo-set-${set.path.join("-")}`, label: set.label, line: `set ${set.label} to "${set.value}" in ${jsonConfig}` });
  if (lines.length === 0) {
    if (backslashed === void 0 && sets.length === 0) say("out", `      ${jsonConfig} already lists the plugin: nothing to do.
`);
  }
  const chain = new EditChain(text);
  const done = [];
  const would = [];
  if (lines.length > 0) {
    const edit = addPluginsToJsonText(text, lines);
    if ("problem" in edit) {
      say("err", `[espresso-notify] ${jsonConfig} ${edit.problem}, so it was left alone. Add ${quoteAll(lines)} to "plugins" yourself.
`);
      manual13.push({ id: "expo-config", label: jsonConfig, line: `add ${quoteAll(lines)} to the "plugins" list of ${jsonConfig}` });
      for (const set of sets) manual13.push(setManual(set));
      return plan;
    }
    chain.accept(edit.text, "plugins");
    done.push(`      Added ${quoteAll(lines)} to expo.plugins in ${jsonConfig}.`);
    would.push(`      Would add ${quoteAll(lines)} to expo.plugins in ${jsonConfig}.`);
  }
  for (const set of sets) {
    const result = setJsonValue(chain.text, set);
    if ("already" in result) continue;
    if ("problem" in result) {
      say("err", `[espresso-notify] ${jsonConfig} ${result.problem}, so ${set.label} was not written. Set it yourself.
`);
      manual13.push(setManual(set));
      continue;
    }
    chain.accept(result.text, set.label);
    done.push(`      Set ${set.label} to "${set.value}" in ${jsonConfig}.`);
    would.push(`      Would set ${set.label} to "${set.value}" in ${jsonConfig}.`);
  }
  const splices = chain.splices(`list the plugin and set ${sets.length} value(s) in ${jsonConfig}`);
  if (splices.length === 0) return plan;
  if (input.dryRun) {
    const unwritable = whyNotWritable(io, configPath);
    if (unwritable !== null) {
      say("err", `[espresso-notify] ${jsonConfig} could not be written (${unwritable}), so it would be left alone. Add ${quoteAll(lines)} to "plugins" yourself.
`);
      manual13.push({ id: "expo-config", label: jsonConfig, line: `add ${quoteAll(lines)} to the "plugins" list of ${jsonConfig}` });
      return plan;
    }
  }
  items.push({ id: "expo-config", file: configPath, label: jsonConfig, result: { kind: "edit", splices }, done: done.join("\n"), would: would.join("\n") });
  return plan;
}
function whyNotWritable(io, file) {
  if (!io.fs.accessSync) return null;
  try {
    io.fs.accessSync(file, 2);
    return null;
  } catch (error) {
    return reasonOf3(error);
  }
}
function prebuildNotice(nativeFolders) {
  if (nativeFolders.length === 0) return [];
  const many = nativeFolders.length > 1;
  return [
    `      The ${nativeFolders.map((name) => `${name}/`).join(" and ")} folder${many ? "s" : ""} already exist${many ? "" : "s"}: the plugin changes the native projects only when you run`,
    "      `npx expo prebuild`, so run it after this step. Do not add --clean if you keep changes of your own in those folders:",
    "      it builds them again from nothing."
  ];
}

// src/expo/native-direct.ts
var IGNORE_FILE = [".git", "ignore"].join("");
function listedIn(gitignore, folder) {
  const name = folder.toLowerCase();
  return gitignore.split(/\r?\n/).some((raw) => {
    const line2 = raw.trim().toLowerCase();
    if (line2 === "" || line2.startsWith("#") || line2.startsWith("!")) return false;
    return [name, `/${name}`, `${name}/`, `/${name}/`, `${name}/*`, `/${name}/*`, `${name}/**`, `/${name}/**`].includes(line2);
  });
}
function holdsProject(io, root, folder) {
  const dir = io.path.join(root, folder);
  if (folder.toLowerCase() === "ios") return listDir(io, dir).some((entry) => entry.directory && entry.name.endsWith(".xcodeproj") && entry.name !== "Pods.xcodeproj");
  return isFile(io, io.path.join(dir, "app", "src", "main", "AndroidManifest.xml")) || isFile(io, io.path.join(dir, "app", "build.gradle")) || isFile(io, io.path.join(dir, "app", "build.gradle.kts"));
}
var CLEAN_NOTE = "The wizard edited ios/ and android/ directly, because they are in your repository. The plugin changes them only when you run `npx expo prebuild`, and `npx expo prebuild --clean` builds them again from nothing: it erases these edits and any of your own, and the plugin writes its own again.";
async function planNativeDirect(input) {
  const { io, root, options, probe } = input;
  const none = { items: [], checks: [] };
  if (options.skipNative) return none;
  const gitignore = readText(io, io.path.join(root, IGNORE_FILE)) ?? "";
  const folders = input.nativeFolders.filter((name) => !listedIn(gitignore, name) && holdsProject(io, root, name));
  if (folders.length === 0) return none;
  let accepted = true;
  if (!probe && !options.dryRun && canAsk(io, options)) {
    const names = folders.map((name) => `${name}/`).join(" and ");
    const answer = await io.confirm(
      `${names} ${folders.length > 1 ? "are" : "is"} in your repository, so the plugin would change ${folders.length > 1 ? "them" : "it"} only at the next \`npx expo prebuild\`. Make the edits of the plugin in the files now (push capability, notification permission, Google services plugin)?`,
      { defaultYes: true }
    );
    accepted = answer !== "no";
  }
  if (!accepted) {
    return { items: [], checks: [`You chose not to edit ${folders.map((name) => `${name}/`).join(" and ")} directly. The plugin changes ${folders.length > 1 ? "them" : "it"} at the next \`npx expo prebuild\`; with \`--clean\` that command builds them again from nothing.`] };
  }
  const parts = [];
  const lowered = folders.map((name) => name.toLowerCase());
  if (lowered.includes("ios")) parts.push(...planIos(io, root, null, true).parts);
  if (lowered.includes("android")) parts.push(...planAndroid(io, root));
  const items = toItems(parts, ORDER);
  return { items, checks: [...items.some((item) => item.result.kind === "edit") ? [CLEAN_NOTE] : [], ...legacyChecks(items)] };
}

// src/expo/index.ts
async function planExpo(ctx) {
  const { io, options, detection, key, probe, givenKey } = ctx;
  const root = detection.root;
  const say = (stream, text) => {
    if (probe) return;
    if (stream === "out") io.out(text);
    else io.err(text);
  };
  const plan = { items: [], manual: [], installs: [], checks: [] };
  const missing = missingPackages(allDependencies(detection.pkg));
  const folder = listDir(io, root);
  const jsonName = findFile(folder, ["app.config.json", "app.json"]);
  const dynamic = findFile(folder, CODE_CONFIGS);
  let jsonText = null;
  if (jsonName) {
    try {
      jsonText = io.fs.readFileSync(io.path.join(root, jsonName)).toString("utf8");
    } catch {
      jsonText = null;
    }
  }
  const askable = canAsk(io, options) && !options.dryRun && !probe;
  const identity = await planIdentity({ io, root, json: jsonName && jsonText !== null ? { name: jsonName, text: jsonText } : null, dynamic, ask: askable });
  for (const line2 of identity.lines) say("out", `${line2}
`);
  if (identity.missing && canAsk(io, options) && !options.dryRun) plan.pending = true;
  plan.checks.push(...identity.checks);
  let eas = false;
  if (identity.offerEas && askable) {
    const answer = await io.confirm(`The app has no EAS project yet. Create it now with \`${EAS_INIT_COMMAND2}\`? It asks you to sign in to Expo itself.`, { defaultYes: true });
    eas = answer !== "no";
    if (!eas) plan.manual.push({ id: "eas-init", label: "EAS project", line: `run \`${EAS_INIT_COMMAND2}\` in this folder: it creates the EAS project and writes extra.eas.projectId` });
  } else if (identity.offerEas && probe) {
    plan.pending = true;
  }
  plan.manual.push(...identity.manual);
  const state = { expoAdded: /* @__PURE__ */ new Map(), easSets: [] };
  const build = (quiet) => planExpoConfig({ io, root, expoAdded: state.expoAdded, say: quiet || probe ? () => void 0 : say, dryRun: options.dryRun, sets: [...identity.sets, ...state.easSets] });
  const installs = [];
  if (missing.length > 0) {
    installs.push({
      id: "expo-install",
      command: installCommand(),
      preview: [],
      run: async () => {
        const result = await runExpoInstall(io, root);
        state.expoAdded = result.expoAdded;
        return { stop: result.ok ? void 0 : result.stop ?? "The install did not finish.", late: [], manual: result.manual, checks: result.checks };
      }
    });
  }
  if (eas) {
    installs.push({
      id: "eas-init",
      command: EAS_INIT_COMMAND2,
      preview: [],
      run: async () => {
        const result = await runEasInit(io, root, jsonName);
        const manual13 = [];
        if (result.ok) state.easSets = result.sets;
        else manual13.push({ id: "eas-init", label: "EAS project", line: `${result.why ?? EAS_INIT_COMMAND2}. Run \`${EAS_INIT_COMMAND2}\` yourself in this folder` });
        return { late: [], manual: manual13, checks: [] };
      }
    });
  }
  let nativeFolders = [];
  if (installs.length === 0) {
    const config = build(false);
    nativeFolders = config.nativeFolders;
    plan.items.push(...config.items);
    plan.manual.push(...config.manual);
    plan.checks.push(...config.checks);
    for (const line2 of prebuildNotice(config.nativeFolders)) say("out", `${line2}
`);
  } else {
    const preview = build(options.dryRun ? false : true);
    nativeFolders = preview.nativeFolders;
    installs[0].preview = preview.items;
    if (options.dryRun) {
      plan.manual.push(...preview.manual);
      plan.checks.push(...preview.checks);
    }
    for (const line2 of prebuildNotice(preview.nativeFolders)) say("out", `${line2}
`);
    plan.installs = installs;
    plan.finish = async () => {
      const config = build(false);
      return { late: config.items, manual: config.manual, checks: config.checks };
    };
  }
  const direct = await planNativeDirect({ io, root, options, probe, nativeFolders });
  plan.checks.push(...direct.checks);
  if (options.skipCode) {
    plan.items.push(...direct.items);
    say("out", "      Render this once at the root of the app, inside your auth provider. The key is not saved anywhere:\n\n");
    say("out", `${hookSnippet(key).split("\n").map((l) => l ? `        ${l}` : l).join("\n")}

`);
    return plan;
  }
  const rootComponent = detection.rootComponent;
  const cfg = planConfigFile(io, root, { rootComponent, key, probe, givenKey });
  if (cfg.differs) (plan.notes ??= []).push(differentKeyNote(cfg.rel));
  const rootPlan = planRootComponent(io, root, "expo", { configFile: cfg.file });
  const configItem = { id: "config-file", file: cfg.file, label: cfg.rel, create: cfg.create, result: cfg.result };
  const hookItem = { id: "root-hook", file: rootPlan.file ?? io.path.join(root, rootPlan.rel), label: rootPlan.rel, result: rootPlan.result };
  plan.items.push(configItem, hookItem, ...direct.items);
  plan.checks.push(...rootPlan.checks);
  for (const note of rootPlan.notes) say("out", `      ${note}
`);
  return plan;
}

// src/web/client-module.ts
var CLIENT_BASE = CONFIG_FILE_BASE;
var COMPONENT_NAME = "EspressoNotify";
var PACKAGE = "@espresso-notify/web";
var CLIENT_FOLDERS = ["src/lib", "lib", "src/utils", "utils", "src"];
function clientBody(key, language) {
  const ts = language === "ts";
  return [
    "// Espresso Notify for the browser. The key below is public: it ships inside the page.",
    "// The secret key (sk_...) never goes into a page.",
    `import { WebPushClient${ts ? ", type SubscribeResult" : ""} } from '${PACKAGE}';`,
    "",
    `export const ${KEY_NAME} = '${key}';`,
    "",
    `export const push = new WebPushClient({ projectId: ${KEY_NAME} });`,
    "",
    '// Call it from a click ("Enable notifications"): a browser asks for the permission only after a tap or a click.',
    `export async function enableNotifications()${ts ? ": Promise<SubscribeResult>" : ""} {`,
    "  try {",
    "    return await push.trySubscribe();",
    "  } catch (error) {",
    "    return { ok: false, reason: 'server_error', message: error instanceof Error ? error.message : String(error) };",
    "  }",
    "}",
    "",
    "// A visitor who already allowed notifications is subscribed again on the next visit, with no prompt.",
    "if (typeof window !== 'undefined' && push.getPermissionState() === 'granted') void push.trySubscribe();",
    ""
  ].join("\n");
}
function clientContent(key, language, dirNew) {
  const body = clientBody(key, language);
  return `${createdHeader("//", body, dirNew)}
${body}`;
}
function componentBody() {
  return ["'use client';", "", `import './${CLIENT_BASE}';`, "", `export function ${COMPONENT_NAME}() {`, "  return null;", "}", ""].join("\n");
}
function pluginBody(importPath) {
  return [`import '${importPath}';`, "", "export default defineNuxtPlugin(() => {});", ""].join("\n");
}
function buttonSnippet(web) {
  const call = "enableNotifications()";
  const jsx = `<button onClick={() => ${call}}>Enable notifications</button>`;
  const vue = `<button @click="${call}">Enable notifications</button>`;
  switch (web.framework) {
    case "sveltekit":
      return `<button on:click={() => ${call}}>Enable notifications</button>`;
    case "angular":
      return `<button (click)="enable()">Enable notifications</button>  // in the component: enable() { void enableNotifications(); }`;
    case "nuxt":
    case "vue-cli":
      return vue;
    case "astro":
      return `<button id="enable-notifications">Enable notifications</button> and, in a <script> of the same page: document.getElementById('enable-notifications')?.addEventListener('click', () => ${call});`;
    case "vite":
      if (web.ui === "vue") return vue;
      if (web.ui === "svelte") return `<button onclick={() => ${call}}>Enable notifications</button>`;
      return jsx;
    case "next":
    case "cra":
    case "solidstart":
    case "remix":
    case "react-router":
      return jsx;
    default:
      return `button.addEventListener('click', () => ${call});`;
  }
}
var componentExt = (language) => language === "ts" ? "tsx" : "jsx";
var slashed = (io, root, file) => io.path.relative(root, file).split(io.path.sep).join("/");
function clientFolder(io, root) {
  for (const candidate of CLIENT_FOLDERS) {
    let dir = root;
    let ok = true;
    for (const part of candidate.split("/")) {
      const name = findFolder(listDir(io, dir), part);
      if (!name) {
        ok = false;
        break;
      }
      dir = io.path.join(dir, name);
    }
    if (ok) return { folder: dir, dirNew: false };
  }
  return { folder: io.path.join(root, "lib"), dirNew: true };
}
var manualClient = (rel5, file, key, language, reason) => ({
  kind: "manual",
  why: `${rel5} ${reason}, so the wizard did not change it. Make a module that holds the public key and the client, for example:`,
  snippet: clientBody(key, language).trimEnd(),
  file
});
function planClientFile(io, root, input) {
  const { folder, dirNew } = clientFolder(io, root);
  const present = dirNew ? void 0 : findFile(listDir(io, folder), [`${CLIENT_BASE}.ts`, `${CLIENT_BASE}.js`]);
  const name = present ?? `${CLIENT_BASE}.${input.language}`;
  const file = io.path.join(folder, name);
  const base = { file, rel: slashed(io, root, file), dirNew, moduleFile: file };
  const language = present ? present.endsWith(".ts") ? "ts" : "js" : input.language;
  if (!present) {
    const text2 = clientContent(input.key, input.language, dirNew);
    return { ...base, create: true, result: { kind: "edit", splices: [{ start: 0, end: 0, text: text2, why: "create the module that holds the public key and the client" }] } };
  }
  const text = readInsideRoot(io, root, file);
  if (typeof text !== "string") return { ...base, create: false, result: manualClient(base.rel, file, input.key, language, "could not be read") };
  const plan = existingKeyFile(base, text, input, (reason) => manualClient(base.rel, file, input.key, language, reason));
  return { ...plan, moduleFile: file };
}
function readInsideRoot(io, root, file) {
  const inside = resolveInside(io, root, root, io.path.relative(root, file));
  return typeof inside === "string" ? readBounded(io, inside) : inside;
}
function planOwnedFile(io, root, file, body, why) {
  const rel5 = slashed(io, root, file);
  const folder = io.path.dirname(file);
  const dirNew = !isDir(io, folder);
  if (!isFile(io, file)) {
    const text2 = `${createdHeader("//", body, dirNew)}
${body}`;
    return { file, rel: rel5, create: true, dirNew, result: { kind: "edit", splices: [{ start: 0, end: 0, text: text2, why }] } };
  }
  const manual13 = (reason) => ({
    file,
    rel: rel5,
    create: false,
    dirNew: false,
    result: { kind: "manual", why: `${rel5} ${reason}, so the wizard did not change it. It should hold:`, snippet: body.trimEnd(), file }
  });
  const text = readInsideRoot(io, root, file);
  if (typeof text !== "string") return manual13("could not be read");
  let header = null;
  try {
    header = parseCreatedHeader(text);
  } catch (error) {
    if (!(error instanceof MarkError)) throw error;
    return manual13("has a header the wizard cannot read");
  }
  const already = { file, rel: rel5, create: false, dirNew: header?.dir === "new", result: { kind: "already", why: `${rel5} is already as the wizard writes it.` } };
  if (header === null) return text === body ? already : manual13("exists and is not a file the wizard wrote");
  const content = text.slice(header.end);
  if (header.intact && markHash(content) === markHash(body)) return already;
  return manual13("was edited after the wizard wrote it, or the wizard writes something else now");
}
function planNextComponent(io, root, folder, language) {
  const present = findFile(listDir(io, folder), [`${COMPONENT_NAME}.tsx`, `${COMPONENT_NAME}.jsx`]);
  return planOwnedFile(io, root, io.path.join(folder, present ?? `${COMPONENT_NAME}.${componentExt(language)}`), componentBody(), "create the client component that loads the module");
}
function planNuxtPlugin(io, root, clientFile, language) {
  const appFolder = findFolder(listDir(io, root), "app");
  const parent = appFolder ? io.path.join(root, appFolder) : root;
  const plugins = findFolder(listDir(io, parent), "plugins") ?? "plugins";
  const file = io.path.join(parent, plugins, `${CLIENT_BASE}.client.${language}`);
  const importPath = importPathFrom(io, file, clientFile);
  return planOwnedFile(io, root, file, pluginBody(importPath), "create the plugin that loads the module in the browser");
}
function importPathFrom(io, from, target) {
  const relative3 = io.path.relative(io.path.dirname(from), target.replace(/\.(?:[cm]?[jt]sx?)$/, "")).split(io.path.sep).join("/");
  return relative3.startsWith(".") ? relative3 : `./${relative3}`;
}

// src/web/closing-facts.ts
var REWRITE_FILES = ["vercel.json", "netlify.toml", "_redirects", "firebase.json", "static.json", "staticwebapp.config.json", "render.yaml", ".htaccess"];
var SINGLE_PAGE = /* @__PURE__ */ new Set(["vite", "cra", "angular", "vue-cli"]);
var VUE_CLI_NOTE = "Vue CLI is in maintenance mode; Vue recommends create-vue (Vite) for new projects.";
function frameworkNotes(web) {
  if (web.framework === "vue-cli") return [VUE_CLI_NOTE];
  if (web.framework === "astro") {
    return ["Astro loads the client from one processed script in the shared layout (or in the only page with <html), once per page; a page that does not use that layout does not load it."];
  }
  return [];
}
var SIDE_EFFECTS_NOTE = 'package.json says "sideEffects": false, so the bundler keeps the Espresso Notify module only in pages that use it. Import enableNotifications where the button is (as shown above), so the module is in the page and a returning visitor is subscribed again.';
function inspectWeb(io, root) {
  const pkg = readPackage(io, root);
  const web = detectWeb(io, root, pkg, true);
  const folders = [root, ...web?.publicDir && web.publicDir !== "." ? [io.path.join(root, ...web.publicDir.split("/"))] : []];
  const rewrites = (web ? SINGLE_PAGE.has(web.framework) : false) || folders.some((folder) => findFile(listDir(io, folder), REWRITE_FILES) !== void 0);
  const notes = web ? frameworkNotes(web) : [];
  if (web?.hasBundler && pkg?.sideEffects === false) notes.push(SIDE_EFFECTS_NOTE);
  const facts = { button: buttonSnippet(web ?? { framework: "plain" }), devPort: web?.devPort ?? 5173, rewrites, ...notes.length > 0 ? { notes } : {} };
  return { android: null, ios: null, eas: null, web: facts };
}

// src/web/entry.ts
var IMPORT_TAG3 = "web-import";
var SCRIPT_EXTENSIONS = [".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs"];
function editsEntry(web) {
  switch (web.framework) {
    case "vite":
    case "cra":
    case "angular":
    case "sveltekit":
    case "vue-cli":
    case "solidstart":
      return true;
    case "next":
      return web.router === "pages";
    case "remix":
    case "react-router":
      return web.entry !== null;
    case "nuxt":
    case "astro":
    case "other":
    case "plain":
      return false;
    default:
      return exhaustive(web.framework);
  }
}
var importLine2 = (path, quote2 = "'", semi = ";") => `import ${quote2}${path}${quote2}${semi}`;
function manual11(file, rel5, why, path, create = false) {
  return {
    file,
    rel: rel5,
    create,
    dirNew: false,
    result: {
      kind: "manual",
      why: `The client was not imported: ${why}. Add this line after your last import in ${rel5}, so the module loads in the browser:`,
      snippet: importLine2(path),
      file: file ?? rel5
    }
  };
}
function siblings(io, file) {
  const dir = io.path.dirname(file);
  const base = io.path.basename(file).replace(/\.[^.]+$/, "").toLowerCase();
  return listDir(io, dir).filter((entry) => !entry.directory && SCRIPT_EXTENSIONS.some((ext) => entry.name.toLowerCase() === `${base}${ext}`)).map((entry) => entry.name);
}
function importedByHand(program, text, path) {
  const strip = (source) => source.replace(/\.(?:[cm]?[jt]sx?)$/, "");
  const marked = (at) => {
    const begin = text.lastIndexOf("@espresso-notify begin web-import", at);
    const end = text.lastIndexOf("@espresso-notify end web-import", at);
    return begin >= 0 && begin > end;
  };
  return program.body.some((node) => node.type === "ImportDeclaration" && strip(node.source.value) === strip(path) && !marked(node.start ?? 0));
}
function planEntry(io, root, web, clientFile, language) {
  const guess = io.path.join(root, "src", "main");
  if (web.framework === "sveltekit" && web.entry === null) return planHooksClient(io, root, clientFile, language);
  if (!editsEntry(web)) {
    const rel6 = web.entry ?? "the entry point of your app";
    return manual11(web.entry ? io.path.join(root, ...web.entry.split("/")) : null, rel6, `the wizard does not edit the entry of ${web.label || FRAMEWORK_LABELS[web.framework]}`, importPathFrom(io, web.entry ? io.path.join(root, ...web.entry.split("/")) : guess, clientFile));
  }
  if (web.entry === null) return manual11(null, "the entry point of your app", web.entryWhy ?? "no entry point was found", importPathFrom(io, guess, clientFile));
  const file = io.path.join(root, ...web.entry.split("/"));
  const rel5 = web.entry;
  const path = importPathFrom(io, file, clientFile);
  const found = siblings(io, file);
  if (found.length > 1 && !namedByHtml(io, root, file)) {
    return manual11(file, rel5, `more than one file could be the entry (${found.join(", ")})`, path);
  }
  const source = loadInside(io, root, file);
  if (isUnsafe(source)) return manual11(file, rel5, source.why, path);
  return planImportIn(source, path);
}
function namedByHtml(io, root, file) {
  const html = readInside(io, root, "index.html");
  if (typeof html !== "string") return false;
  const name = io.path.basename(file).toLowerCase();
  return (html.match(/<script\b[^>]*>/gi) ?? []).some((tag) => /\btype\s*=\s*["']module["']/i.test(tag) && tag.toLowerCase().includes(`/${name}`));
}
function planImportIn(source, path) {
  const { text, ast, rel: rel5, file } = source;
  const base = { file, rel: rel5, create: false, dirNew: false };
  if (importedByHand(ast.program, text, path)) {
    return { ...base, result: { kind: "already", why: `${rel5} already imports the client module.` } };
  }
  const anchor = importAnchor(text, ast.program);
  if (isUnsafe(anchor)) return manual11(file, rel5, anchor.why, path);
  const style = styleOf(text, ast.program);
  const spec = { file: rel5, tag: IMPORT_TAG3, comment: "//", anchor, body: importLine2(path, style.quote, style.semi) };
  const result = mergeBlock(text, spec);
  if (result.kind === "manual") return { ...base, result: { ...result, why: `The client was not imported: ${result.why} Add this line after your last import in ${rel5}.`, snippet: importLine2(path, style.quote, style.semi) } };
  return { ...base, result };
}
function planHooksClient(io, root, clientFile, language) {
  const srcName = listDir(io, root).find((entry) => entry.directory && entry.name.toLowerCase() === "src")?.name;
  const rel5 = `src/hooks.client.${language}`;
  if (!srcName) return manual11(null, rel5, "the app has no src folder", importPathFrom(io, io.path.join(root, "src", `hooks.client.${language}`), clientFile));
  const file = io.path.join(root, srcName, `hooks.client.${language}`);
  const body = `${importLine2(importPathFrom(io, file, clientFile))}
`;
  const text = `${createdHeader("//", body, false)}
${body}`;
  return { file, rel: rel5, create: true, dirNew: false, result: { kind: "edit", splices: [{ start: 0, end: 0, text, why: "create the client hook that loads the module" }] } };
}

// src/web/astro-layout.ts
var MAX_FILES = 2e3;
var MAX_DEPTH2 = 8;
var INDENT = "  ";
function astroFiles(io, root, folder) {
  const src = listDir(io, root).find((entry) => entry.directory && entry.name.toLowerCase() === "src")?.name;
  if (!src) return [];
  const found = [];
  let visited = 0;
  const walk2 = (rel5, depth) => {
    if (depth > MAX_DEPTH2) return;
    for (const entry of listDir(io, io.path.join(root, ...rel5.split("/"))).sort((a, b) => a.name < b.name ? -1 : 1)) {
      visited += 1;
      if (visited > MAX_FILES || entry.name.startsWith(".")) continue;
      if (entry.directory) walk2(`${rel5}/${entry.name}`, depth + 1);
      else if (/\.astro$/i.test(entry.name)) found.push(`${rel5}/${entry.name}`);
    }
  };
  const layoutDir = listDir(io, io.path.join(root, src)).find((entry) => entry.directory && entry.name.toLowerCase() === folder)?.name;
  if (layoutDir) walk2(`${src}/${layoutDir}`, 0);
  return found;
}
function markupOf(text) {
  const fence = /^\s*---[ \t]*\r?\n[\s\S]*?\r?\n---[ \t]*(?:\r?\n|$)/.exec(text);
  return (fence ? text.slice(fence[0].length) : text).replace(/<!--[\s\S]*?-->/g, "");
}
var hasHtml = (text) => /<html[\s>]/i.test(markupOf(text));
var hasSlot = (text) => /<slot[\s/>]/i.test(markupOf(text));
var readText4 = (io, root, rel5) => {
  const text = readInside(io, root, rel5);
  return isUnsafe(text) ? null : text;
};
function astroCandidates(io, root) {
  const layouts = astroFiles(io, root, "layouts").filter((rel5) => {
    const text = readText4(io, root, rel5);
    return text !== null && hasHtml(text) && hasSlot(text);
  });
  if (layouts.length > 0) return layouts;
  return astroFiles(io, root, "pages").filter((rel5) => {
    const text = readText4(io, root, rel5);
    return text !== null && hasHtml(text);
  });
}
function styleOfFrontmatter(text) {
  const found = /^[ \t]*import\b[^\n]*?(['"])[^\n'"]*\1(;?)[ \t]*$/m.exec(text);
  return found ? { quote: found[1], semi: found[2] } : { quote: "'", semi: ";" };
}
function islandFramework(io, root) {
  const pkg = readPackage(io, root);
  const deps = pkg ? allDependencies(pkg) : {};
  return ["react", "preact", "vue", "svelte", "solid-js"].find((name) => deps[name] !== void 0) ?? "<framework>";
}
function astroScript(body) {
  return ["<script>", commentLine("//", `@espresso-notify begin ${IMPORT_TAG3} sha:${markHash(body)}`, INDENT), body, commentLine("//", `@espresso-notify end ${IMPORT_TAG3}`, INDENT), "</script>"].join("\n");
}
function planAstro(io, root, web, clientFile) {
  const candidates2 = astroCandidates(io, root);
  const sample = importPathFrom(io, io.path.join(root, "src", "layouts", "Layout.astro"), clientFile);
  const sampleScript = astroScript(`${INDENT}${importLine2(sample)}`);
  const byHand = (why, rel6, file2 = null) => {
    const plan = manual11(file2, rel6, why, sample);
    const note = `${why}. Put this script at the end of the layout every page uses, outside any component with a client: directive and without is:inline:

${sampleScript.split("\n").map((l) => `    ${l}`).join("\n")}

  Or import the module from a component that you load with client:only="${islandFramework(io, root)}".`;
    return { ...plan, result: { kind: "manual", why: note, snippet: sampleScript, file: file2 ?? rel6 } };
  };
  if (candidates2.length === 0) return byHand("no layout or page with <html was found under src", "your Astro layout");
  if (candidates2.length > 1) return byHand(`more than one file could hold the script (${candidates2.join(", ")})`, candidates2[0]);
  const rel5 = candidates2[0];
  const file = io.path.join(root, ...rel5.split("/"));
  const text = readInside(io, root, rel5);
  if (isUnsafe(text)) return byHand(text.why, rel5, file);
  const style = styleOfFrontmatter(text);
  const path = importPathFrom(io, file, clientFile);
  const body = `${INDENT}${importLine2(path, style.quote, style.semi)}`;
  const base = { file, rel: rel5, create: false, dirNew: false };
  const spec = { file: rel5, tag: IMPORT_TAG3, comment: "//", anchor: null, body, indent: INDENT };
  if (/@espresso-notify (?:begin|end) web-import/.test(text)) {
    const result = mergeBlock(text, spec);
    return { ...base, result: result.kind === "manual" ? { ...result, why: `The client was not added: ${result.why}`, snippet: astroScript(body) } : result };
  }
  try {
    return { ...base, result: { kind: "edit", splices: [insertionAt(text, text.length, astroScript(body), "add the processed script that loads the client")] } };
  } catch {
    return byHand(`the end of ${rel5} is not a line the wizard can add to`, rel5, file);
  }
}

// src/web/react-entry.ts
var import_parser4 = __toESM(require_lib());
var REMIX_ENTRY_CLIENT = `import { RemixBrowser } from '@remix-run/react';
import { startTransition, StrictMode } from 'react';
import { hydrateRoot } from 'react-dom/client';

startTransition(() => {
  hydrateRoot(
    document,
    <StrictMode>
      <RemixBrowser />
    </StrictMode>
  );
});
`;
var REACT_ROUTER_ENTRY_CLIENT = `import { startTransition, StrictMode } from 'react';
import { hydrateRoot } from 'react-dom/client';
import { HydratedRouter } from 'react-router/dom';

startTransition(() => {
  hydrateRoot(
    document,
    <StrictMode>
      <HydratedRouter />
    </StrictMode>
  );
});
`;
var SDK_IMPORT = /(?:^|\n)\s*import\s+(?:[^'"\n]*\bfrom\s+)?['"]@espresso-notify\/web(?:\/[^'"]*)?['"]/;
function createdEntryClient(framework) {
  return framework === "remix" ? REMIX_ENTRY_CLIENT : REACT_ROUTER_ENTRY_CLIENT;
}
function planReactEntry(io, root, web, clientFile, language) {
  const guess = io.path.join(root, "app", "entry.client");
  const fallback = importPathFrom(io, guess, clientFile);
  const pkg = readPackage(io, root);
  if (web.framework !== "remix" && web.framework !== "react-router") return manual11(null, "app/entry.client.tsx", `${web.label} has no browser entry the wizard knows`, fallback);
  if (web.framework === "react-router" && !(pkg && allDependencies(pkg)["@react-router/dev"] !== void 0)) {
    return manual11(null, "app/entry.client.tsx", "React Router is not in framework mode (`@react-router/dev` is not a dependency)", fallback);
  }
  if (web.entry !== null) {
    const file2 = io.path.join(root, ...web.entry.split("/"));
    const path2 = importPathFrom(io, file2, clientFile);
    const found = siblings(io, file2);
    if (found.length > 1) return manual11(file2, web.entry, `more than one file could be the entry (${found.join(", ")})`, path2);
    const source2 = loadInside(io, root, file2);
    if (isUnsafe(source2)) return manual11(file2, web.entry, source2.why, path2);
    if (SDK_IMPORT.test(source2.text)) {
      return { file: file2, rel: web.entry, create: false, dirNew: false, result: { kind: "already", why: `${web.entry} already imports the client of Espresso Notify.` } };
    }
    return planImportIn(source2, path2);
  }
  const appName = listDir(io, root).find((entry) => entry.directory && entry.name.toLowerCase() === "app")?.name;
  const extension = language === "ts" ? "tsx" : "jsx";
  const rel5 = `${appName ?? "app"}/entry.client.${extension}`;
  if (!appName) return manual11(null, rel5, "the app has no app folder", fallback);
  const file = io.path.join(root, appName, `entry.client.${extension}`);
  const path = importPathFrom(io, file, clientFile);
  if (isFile(io, file)) return manual11(file, rel5, `${rel5} exists and is not the entry the wizard found`, path);
  const base = createdEntryClient(web.framework);
  const source = { file, rel: rel5, text: base, ast: (0, import_parser4.parse)(base, { sourceType: "module", plugins: ["typescript", "jsx"] }) };
  const merged = planImportIn(source, path);
  if (merged.result.kind !== "edit") return { ...merged, file, rel: rel5, create: true };
  const body = applySplices(Buffer.from(base), merged.result.splices).toString("utf8");
  const text = `${createdHeader("//", body, false)}
${body}`;
  return {
    file,
    rel: rel5,
    create: true,
    dirNew: false,
    result: { kind: "edit", splices: [{ start: 0, end: 0, text, why: `create the browser entry of ${web.label} with its default content and the client import` }] }
  };
}

// src/web/next-app.ts
var COMPONENT_TAG = "web-component";
function walk(node, visit, parent = null) {
  visit(node, parent);
  for (const [key, value] of Object.entries(node)) {
    if (key === "loc" || key.endsWith("Comments")) continue;
    for (const child of Array.isArray(value) ? value : [value]) {
      if (child && typeof child === "object" && typeof child.type === "string") walk(child, visit, node);
    }
  }
}
var isBody = (node) => node.type === "JSXElement" && node.openingElement.name.type === "JSXIdentifier" && node.openingElement.name.name === "body";
var snippetOf = (path, quote2 = "'", semi = ";") => [`import { ${COMPONENT_NAME} } from ${quote2}${path}${quote2}${semi}`, "", "// as the first child of <body> in the layout:", `<${COMPONENT_NAME} />`].join("\n");
function manual12(file, rel5, why, path, style) {
  return {
    file,
    rel: rel5,
    result: {
      kind: "manual",
      why: `The layout was not changed: ${why.replace(/\.$/, "")}. Add the import after your last import in ${rel5}, and the component as the first child of <body>:`,
      snippet: snippetOf(path, style?.quote, style?.semi),
      file: file ?? rel5
    }
  };
}
function onlyBody(source) {
  const found = [];
  walk(source.ast.program, (node, parent) => {
    if (isBody(node)) found.push({ body: node, parent });
  });
  if (found.length === 0) return { why: `${source.rel} has no <body> (it may be in a component the layout imports)` };
  if (found.length > 1) return { why: `${source.rel} has more than one <body>` };
  return found[0];
}
function unitOf4(text, found, indent) {
  const parent = found.parent;
  if (parent && parent.type === "JSXElement" && parent.start !== null && parent.start !== void 0) {
    const parentIndent = lineIndent(text, parent.start);
    if (indent.length > parentIndent.length && indent.startsWith(parentIndent) && lineIndent(text, found.body.start ?? 0) === indent) return indent.slice(parentIndent.length);
  }
  return indent.includes("	") ? "	" : "  ";
}
var lineStartOf2 = (text, at) => text.lastIndexOf("\n", at - 1) + 1;
function writtenByHand(source) {
  const { text, ast } = source;
  const blocks = findBlocks(text).blocks.filter((b) => b.tag === COMPONENT_TAG || b.tag === IMPORT_TAG3);
  const inside = (at) => blocks.some((b) => at >= b.start && at < b.end);
  let element = false;
  walk(ast.program, (node) => {
    if (node.type === "JSXOpeningElement" && node.name.type === "JSXIdentifier" && node.name.name === COMPONENT_NAME && !inside(node.start ?? 0)) element = true;
  });
  const imported = ast.program.body.some((node) => node.type === "ImportDeclaration" && node.specifiers.some((s) => s.local.name === COMPONENT_NAME) && !inside(node.start ?? 0));
  return { element, imported };
}
function planLayoutIn(source, path) {
  const { text, ast, rel: rel5, file } = source;
  const style = styleOf(text, ast.program);
  const fail2 = (why) => manual12(file, rel5, why, path, style);
  const marks = findBlocks(text);
  const mark = (tag) => marks.blocks.find((b) => b.tag === tag);
  const spoiled = (tag) => marks.malformed.some((p) => p.tag === tag);
  if (spoiled(COMPONENT_TAG) || spoiled(IMPORT_TAG3)) return fail2("the marks of the wizard in this file are not well formed");
  const hand = writtenByHand(source);
  const component = mark(COMPONENT_TAG);
  if (hand.element && !component) {
    const note = hand.imported ? { kind: "already", why: `${rel5} already renders ${COMPONENT_NAME}.` } : { kind: "manual", why: `${rel5} renders ${COMPONENT_NAME} but does not import it from the module the wizard wrote.`, snippet: snippetOf(path, style.quote, style.semi), file };
    return { file, rel: rel5, result: note };
  }
  const importBody = `import { ${COMPONENT_NAME} } from ${style.quote}${path}${style.quote}${style.semi}`;
  const results = [];
  const importMark = mark(IMPORT_TAG3);
  if (!hand.imported || importMark) {
    const anchor = importMark ? 0 : importAnchor(text, ast.program);
    if (isUnsafe(anchor)) return fail2(anchor.why);
    results.push(mergeBlock(text, { file: rel5, tag: IMPORT_TAG3, comment: "//", anchor: typeof anchor === "number" ? anchor : null, body: importBody }));
  }
  if (component) {
    const expected = markHash(component.body);
    results.push(component.intact && expected === component.sha && /<EspressoNotify\b/.test(component.body) ? { kind: "already", why: `The block "${COMPONENT_TAG}" is already in ${rel5}.` } : { kind: "manual", why: `The block "${COMPONENT_TAG}" in ${rel5} was edited after the wizard wrote it.`, snippet: snippetOf(path, style.quote, style.semi), file: rel5 });
  } else {
    const found = onlyBody(source);
    if (isUnsafe(found)) return fail2(found.why);
    const { body } = found;
    const opening = body.openingElement;
    if (opening.selfClosing || !body.closingElement) return fail2("the <body> has no children to put the component before");
    const start2 = body.start ?? 0;
    const openEnd = opening.end ?? 0;
    const lineStart4 = lineStartOf2(text, start2);
    const indent = lineIndent(text, start2);
    const unit = unitOf4(text, found, indent);
    const childIndent = `${indent}${unit}`;
    if (restIsBlank(text, openEnd)) {
      const anchor = nextLine(text, openEnd);
      if (anchor === null) return fail2("the <body> ends on its first line");
      const first = body.children.find((c) => !(c.type === "JSXText" && c.value.trim() === ""));
      const firstIndent = first && first.start !== null && first.start !== void 0 && text.slice(lineStartOf2(text, first.start), first.start).trim() === "" ? lineIndent(text, first.start) : childIndent;
      const spec = { file: rel5, tag: COMPONENT_TAG, comment: "{/*", anchor, body: `${firstIndent}<${COMPONENT_NAME} />`, indent: firstIndent };
      results.push(mergeBlock(text, spec));
    } else {
      const closing2 = body.closingElement;
      const end = closing2.end ?? 0;
      const lineEnd = text.indexOf("\n", end) < 0 ? text.length : text.indexOf("\n", end);
      const alone = text.slice(lineStart4, start2).trim() === "" && text.slice(end, lineEnd).trim() === "" && !text.slice(start2, end).includes("\n");
      if (!alone) return fail2("the <body> shares its line with other code");
      const inner = text.slice(openEnd, closing2.start ?? end).trim();
      const lines = [`${indent}${text.slice(start2, openEnd)}`, `${childIndent}<${COMPONENT_NAME} />`, ...inner === "" ? [] : [`${childIndent}${inner}`], `${indent}</body>`];
      const spec = { file: rel5, tag: COMPONENT_TAG, comment: "{/*", anchor: null, body: lines.join("\n"), indent };
      const range2 = { start: lineStart4, end: nextLine(text, start2) ?? text.length };
      results.push(replaceWithBlock(text, spec, range2));
    }
  }
  const stuck = results.find((r) => r.kind === "manual");
  if (stuck && stuck.kind === "manual") return fail2(stuck.why);
  const splices = [];
  for (const r of results) if (r.kind === "edit") splices.push(...r.splices);
  if (splices.length === 0) return { file, rel: rel5, result: { kind: "already", why: `${rel5} already renders ${COMPONENT_NAME}.` } };
  return { file, rel: rel5, result: { kind: "edit", splices } };
}
function planNextLayout(io, root, layoutRel, componentFile) {
  const guess = io.path.join(root, "app", "layout.tsx");
  if (layoutRel === null) return manual12(null, "app/layout", "no layout was found", importPathFrom(io, guess, componentFile));
  const file = io.path.join(root, ...layoutRel.split("/"));
  const path = importPathFrom(io, file, componentFile);
  const source = load(io, root, file);
  if (isUnsafe(source)) return manual12(file, layoutRel, source.why, path);
  return planLayoutIn(source, path);
}

// src/web/origins.ts
var import_node_url = require("node:url");
var MAX_SUGGESTED_ORIGINS = 10;
var MAX_LENGTH = 255;
var EXAMPLE = "https://www.example.com";
var bad = (why) => ({ ok: false, why });
var LOCAL_HOSTS = /* @__PURE__ */ new Set(["localhost", "127.0.0.1", "::1"]);
function normalizeOrigin(raw) {
  const text = String(raw).trim();
  if (text === "") return bad("it is empty");
  if (text.length > MAX_LENGTH) return bad(`it is longer than ${MAX_LENGTH} characters`);
  if (text.includes("*")) return bad("a wildcard (*) is not allowed; list each site");
  if (/[\\ \t\r\n]/.test(text)) return bad("it has a space or a backslash");
  const head = /^([A-Za-z][A-Za-z0-9+.-]*):(.*)$/s.exec(text);
  if (!head || !head[2].startsWith("//")) return bad(`it must start with https:// (for example ${EXAMPLE})`);
  const scheme = head[1].toLowerCase();
  if (text.includes("?")) return bad("it has a query");
  const hash = text.indexOf("#");
  if (hash >= 0 && text.slice(hash + 1) !== "") return bad("it has a fragment");
  const rest = head[2].slice(2).split("#")[0];
  const slash = rest.indexOf("/");
  const authority = slash < 0 ? rest : rest.slice(0, slash);
  const path = slash < 0 ? "" : rest.slice(slash);
  if (path !== "" && path !== "/") return bad(`it has a path (${path}); an origin is the scheme, the host and the port only, such as ${EXAMPLE}`);
  if (authority.includes("@")) return bad("it has a user name or a password");
  let host;
  let port = "";
  if (authority.startsWith("[")) {
    const close2 = authority.indexOf("]");
    if (close2 < 0) return bad("it is not a valid address");
    host = authority.slice(1, close2);
    const after = authority.slice(close2 + 1);
    if (after !== "") {
      if (!after.startsWith(":") || !/^:\d*$/.test(after)) return bad("it is not a valid address");
      port = after.slice(1);
    }
  } else {
    const colon = authority.lastIndexOf(":");
    host = colon < 0 ? authority : authority.slice(0, colon);
    if (colon >= 0) {
      const after = authority.slice(colon + 1);
      if (!/^\d*$/.test(after)) return bad("it is not a valid address");
      port = after;
    }
  }
  if (host === "") return bad("it has no host");
  if (host.includes("%")) return bad("it is not a valid address");
  if (/[^\x00-\x7f]/.test(host)) {
    const ascii = (0, import_node_url.domainToASCII)(host);
    if (ascii === "") return bad("the host is not a valid name");
    host = ascii;
  }
  host = host.toLowerCase();
  if (scheme !== "https" && scheme !== "http") return bad(`it must start with https:// (for example ${EXAMPLE})`);
  if (scheme === "http" && !LOCAL_HOSTS.has(host)) return bad("http is only allowed for localhost; use https://");
  if (scheme === "https" && port === "443" || scheme === "http" && port === "80") port = "";
  const shown2 = host.includes(":") ? `[${host}]` : host;
  return { ok: true, origin: `${scheme}://${shown2}${port !== "" ? `:${port}` : ""}` };
}
var devOrigin = (web) => `http://localhost:${web.devPort}`;
var REPLACE_ATTEMPTS = 3;
async function suggestOrigins(io, options, web) {
  const interactive = isInteractive(io) && !options.yes;
  const origins = [devOrigin(web)];
  const add = (origin) => {
    if (!origins.includes(origin)) origins.push(origin);
  };
  const reject = (typed, why) => io.err(`[espresso-notify] "${typed.slice(0, 80)}" cannot be used as a site: ${why}.
`);
  for (const typed of options.origins) {
    let result = normalizeOrigin(typed);
    if (!result.ok) {
      reject(typed, result.why);
      if (!interactive) return { ok: false, code: 1 };
      for (let attempt = 0; attempt < REPLACE_ATTEMPTS && !result.ok; attempt += 1) {
        const answer = (await io.ask("Address of your site (https://...), or press Enter to skip it: ")).trim();
        if (answer === "") break;
        result = normalizeOrigin(answer);
        if (!result.ok) reject(answer, result.why);
      }
    }
    if (result.ok) add(result.origin);
  }
  if (interactive && options.origins.length === 0) {
    for (let attempt = 0; attempt < REPLACE_ATTEMPTS; attempt += 1) {
      const answer = (await io.ask("Address of your site (https://...), or press Enter to skip it: ")).trim();
      if (answer === "") break;
      const result = normalizeOrigin(answer);
      if (result.ok) {
        add(result.origin);
        break;
      }
      reject(answer, result.why);
    }
  }
  if (origins.length > MAX_SUGGESTED_ORIGINS) {
    io.err(`[espresso-notify] At most ${MAX_SUGGESTED_ORIGINS} sites can be offered in one run; ${origins.length} were given. Run again with fewer \`--origin\` values.
`);
    return { ok: false, code: 1 };
  }
  return { ok: true, origins };
}
var dryRunLine = (origins) => `These origins would be offered to the dashboard: ${origins.join(", ")}`;
var ORIGINS_STEP_ID = "web-origins";
var WHERE = "Add them under Allowed web origins in the Web Push tab of your project";
function originsLeft(offered, added) {
  if (added === void 0) return [...offered];
  const recorded = new Set(added);
  return offered.filter((origin) => !recorded.has(origin));
}
function originsStep(offered, added) {
  const left = originsLeft(offered, added);
  if (left.length === 0 && offered.length > 0) return null;
  return { id: ORIGINS_STEP_ID, label: "Allowed web origins", line: left.length > 0 ? `${left.join(", ")}. ${WHERE}.` : `${WHERE}, with the address of every site that uses the key.` };
}

// src/web/service-worker.ts
var SW_SCOPE = "/push/espressonotify/";
var SW_FILENAME = "espresso-notify-sw.js";
var SW_PATH = `${SW_SCOPE}${SW_FILENAME}`;
var PACKAGE_NAME = "@espresso-notify/web";
var PACKAGE_EXPORT = "./sw.js";
var WORKER_STEP_ID = "web-worker";
var MAX_WORKER_BYTES = 512 * 1024;
var WORKER_MARKERS = ['self.addEventListener("push"', '"espresso:push"'];
var EXPORT_TARGET = /^\.\/[A-Za-z0-9._/-]+$/;
function readPackageWorker(io, root) {
  let dir = io.path.resolve(root);
  for (; ; ) {
    const folder = io.path.join(dir, "node_modules", ...PACKAGE_NAME.split("/"));
    const text = readText(io, io.path.join(folder, "package.json"));
    if (text !== null) {
      let manifest;
      try {
        manifest = JSON.parse(text);
      } catch {
        return { ok: false, reason: "unreadable" };
      }
      if (manifest.name !== PACKAGE_NAME) return { ok: false, reason: "unreadable" };
      const target = manifest.exports?.[PACKAGE_EXPORT];
      if (typeof target !== "string") return { ok: false, reason: "no-export" };
      if (!EXPORT_TARGET.test(target) || target.includes("..")) return { ok: false, reason: "unreadable" };
      const file = io.path.join(folder, ...target.replace(/^\.\//, "").split("/"));
      const inside = resolveWithin(io, folder, file);
      if (!inside.ok) return { ok: false, reason: "unreadable" };
      try {
        const stat = io.fs.lstatSync(inside.real);
        if (!stat.isFile() || stat.size > MAX_WORKER_BYTES) return { ok: false, reason: "unreadable" };
        const bytes = io.fs.readFileSync(inside.real);
        const content = bytes.toString("utf8");
        if (bytes.length > MAX_WORKER_BYTES || !WORKER_MARKERS.every((marker) => content.includes(marker))) return { ok: false, reason: "unreadable" };
        return { ok: true, bytes, file, version: typeof manifest.version === "string" ? manifest.version : null };
      } catch {
        return { ok: false, reason: "unreadable" };
      }
    }
    const parent = io.path.dirname(dir);
    if (parent === dir) return { ok: false, reason: "not-installed" };
    dir = parent;
  }
}
var OTHER_WORKERS = /^(?:sw|service-worker|firebase-messaging-sw|OneSignalSDKWorker|OneSignalSDK\.sw|ngsw-worker|workbox-[\w-]+|sw-[\w-]+)\.js$/i;
var slashed2 = (io, root, file) => io.path.relative(root, file).split(io.path.sep).join("/");
var prefixOf = (base) => `/${base.replace(/^\/+|\/+$/g, "")}/`;
function workerSummary(rel5, text, verb, oldBytes) {
  const bytes = Buffer.byteLength(text, "utf8");
  const lines = text.split(/\r?\n/);
  const head = lines.slice(0, 3).map((line2) => `  ${line2.length > 120 ? `${line2.slice(0, 117)}...` : line2}`);
  const size = oldBytes === void 0 ? `${bytes} bytes` : `${oldBytes} bytes -> ${bytes} bytes`;
  return [`${verb} ${rel5} (${size}); the first lines:`, ...head, `  ... (${Math.max(0, lines.length - 3)} more lines, the worker of the package)`].join("\n");
}
var manualWorker = (rel5, file, packageFile, why) => ({
  kind: "manual",
  why: `${rel5} ${why}, so the wizard did not change it; if it is an older copy of the Espresso Notify worker, replace it with this file: ${packageFile ?? `${PACKAGE_NAME}/sw.js`}`,
  snippet: `copy ${packageFile ?? `${PACKAGE_NAME}/sw.js`} to ${rel5}`,
  file
});
function planWorker(io, root, web, packageWorker, packageFile = null) {
  const notes = [];
  const checks = [];
  const base = { checks, notes, dirNew: false };
  if (web.publicDir === null) {
    const path = web.publicManual?.path ?? `public${SW_PATH}`;
    return {
      ...base,
      file: null,
      rel: path,
      action: "manual",
      create: false,
      result: {
        kind: "manual",
        why: `The service worker was not placed: ${web.publicManual?.why ?? "the wizard could not tell which folder the server serves at the root"}. Copy ${packageFile ?? `${PACKAGE_NAME}/sw.js`} to ${path}.`,
        snippet: `copy ${packageFile ?? `${PACKAGE_NAME}/sw.js`} to ${path}`,
        file: path
      }
    };
  }
  const publicFolder = web.publicDir === "." ? root : io.path.join(root, ...web.publicDir.split("/"));
  const scopeFolder = io.path.join(publicFolder, ...SW_SCOPE.split("/").filter(Boolean));
  const file = io.path.join(scopeFolder, SW_FILENAME);
  const rel5 = slashed2(io, root, file);
  const packageText = packageWorker.toString("utf8");
  for (const entry of listDir(io, publicFolder)) {
    if (!entry.directory && OTHER_WORKERS.test(entry.name)) {
      checks.push(`${slashed2(io, root, io.path.join(publicFolder, entry.name))} is another service worker; the wizard left it as it is. It works beside Espresso Notify because the scope of Espresso Notify is the folder ${SW_SCOPE}.`);
    }
  }
  if (web.base) {
    const prefix = prefixOf(web.base);
    checks.push(
      `The app is served under ${prefix}, so the worker answers at ${prefix}${SW_PATH.slice(1)}. The wizard did not move it; pass \`swPath: '${prefix}${SW_PATH.slice(1)}', swScope: '${prefix}${SW_SCOPE.slice(1)}'\` to \`new WebPushClient(...)\`.`
    );
  }
  const dirNew = !isDir(io, scopeFolder);
  if (!isFile(io, file)) {
    const text2 = `${createdHeader("//", packageText, dirNew)}
${packageText}`;
    return {
      ...base,
      dirNew,
      file,
      rel: rel5,
      action: "create",
      create: true,
      result: { kind: "edit", splices: [{ start: 0, end: 0, text: text2, why: "copy the service worker of the package" }] },
      summary: workerSummary(rel5, text2, "Create")
    };
  }
  let current;
  try {
    current = io.fs.readFileSync(file);
  } catch {
    return { ...base, dirNew: false, file, rel: rel5, action: "manual", create: false, result: manualWorker(rel5, file, packageFile, "could not be read") };
  }
  const text = current.toString("utf8");
  let header = null;
  try {
    header = parseCreatedHeader(text);
  } catch (error) {
    if (!(error instanceof MarkError)) throw error;
    return { ...base, dirNew: false, file, rel: rel5, action: "manual", create: false, result: manualWorker(rel5, file, packageFile, "has a header the wizard cannot read") };
  }
  if (header === null) {
    if (text === packageText) return { ...base, dirNew: false, file, rel: rel5, action: "already", create: false, result: { kind: "already", why: `${rel5} is the worker of the package.` } };
    return { ...base, dirNew: false, file, rel: rel5, action: "manual", create: false, result: manualWorker(rel5, file, packageFile, "exists and is not the worker of the package") };
  }
  const body = text.slice(header.end);
  if (body === packageText) return { ...base, dirNew: header.dir === "new", file, rel: rel5, action: "already", create: false, result: { kind: "already", why: `${rel5} is the worker of the package.` } };
  if (!header.intact || markHash(body) !== header.sha) {
    return { ...base, dirNew: header.dir === "new", file, rel: rel5, action: "manual", create: false, result: manualWorker(rel5, file, packageFile, "was edited after the wizard wrote it") };
  }
  const renewed = `${createdHeader("//", packageText, header.dir === "new")}
${packageText}`;
  return {
    ...base,
    dirNew: header.dir === "new",
    file,
    rel: rel5,
    action: "update",
    create: false,
    result: { kind: "edit", splices: [{ start: 0, end: current.length, text: renewed, why: "renew the service worker from the package" }] },
    summary: workerSummary(rel5, renewed, "Replace", current.length)
  };
}

// src/web/worker-update.ts
var UPDATE = `Update the package (\`${PACKAGE_NAME}@latest\`) and run the wizard again.`;
function workerItem(plan) {
  const update = plan.action === "update";
  return {
    id: WORKER_STEP_ID,
    file: plan.file,
    label: plan.rel,
    create: plan.create,
    result: plan.result,
    done: update ? `Updated ${plan.rel} to the worker of the installed package.` : `Wrote ${plan.rel}.`,
    would: `Would ${update ? "update" : "create"}: ${plan.rel}`,
    ...plan.summary ? { summary: plan.summary } : {}
  };
}
function planWorkerUpdate(io, root, web) {
  const read = readPackageWorker(io, root);
  if (!read.ok) {
    const why = read.reason === "no-export" ? `The installed ${PACKAGE_NAME} has no \`./sw.js\` export, so it is too old for the wizard. ${UPDATE}` : read.reason === "not-installed" ? `${PACKAGE_NAME} is not in node_modules after the install. Install it with your package manager and run the wizard again.` : `The service worker of ${PACKAGE_NAME} could not be read from node_modules. Install the package again and run the wizard again.`;
    return { stop: why, checks: [] };
  }
  const plan = planWorker(io, root, web, read.bytes, read.file);
  if (plan.result.kind === "manual") return { manual: { id: WORKER_STEP_ID, label: plan.rel, line: plan.result.why }, checks: plan.checks, action: plan.action };
  return { item: workerItem(plan), checks: plan.checks, action: plan.action };
}

// src/web/install.ts
function installInvocation(manager) {
  const spec = packageSpec(PACKAGE_NAME);
  switch (manager) {
    case "yarn":
      return { tool: "yarn", args: ["add", spec] };
    case "pnpm":
      return { tool: "pnpm", args: ["add", spec] };
    case "bun":
      return { tool: "bun", args: ["add", spec] };
    default:
      return { tool: "npm", args: ["install", spec] };
  }
}
function installCommand2(manager) {
  const { tool, args } = installInvocation(manager);
  return `${tool} ${args.join(" ")}`;
}
function start(io, root, manager) {
  return new Promise((resolve) => {
    let child;
    try {
      const { tool, args } = installInvocation(manager);
      const invocation = invoke(tool, args, io.platform, io.env);
      child = io.spawn(invocation.file, invocation.args, { cwd: root, ...invocation.env ? { env: invocation.env } : {}, shell: false, windowsHide: true, stdio: "inherit" });
    } catch (error) {
      resolve(error instanceof Error ? error : new Error(String(error)));
      return;
    }
    child.on("error", (error) => resolve(error));
    child.on("close", (code) => resolve(code ?? 1));
  });
}
function workerPath(web) {
  if (web.publicDir === null) return null;
  return [...web.publicDir === "." ? [] : web.publicDir.split("/"), ...SW_SCOPE.split("/").filter(Boolean), SW_FILENAME].join("/");
}
function workerPreview(io, root, web) {
  const rel5 = workerPath(web);
  if (rel5 === null) return null;
  const file = io.path.join(root, ...rel5.split("/"));
  return {
    id: WORKER_STEP_ID,
    file,
    label: rel5,
    create: true,
    result: { kind: "edit", splices: [{ start: 0, end: 0, text: "", why: "copy the service worker of the package" }] },
    summary: `Create ${rel5}: the service worker of ${PACKAGE_NAME}, copied from the package after it is installed (a header line first, then the worker).`,
    would: `Would create: ${rel5}`
  };
}
function workerOutcome(io, root, web) {
  const change = planWorkerUpdate(io, root, web);
  if (change.stop !== void 0) return { stop: `[espresso-notify] ${change.stop}`, late: [], manual: [], checks: [] };
  return { late: change.item ? [change.item] : [], manual: change.manual ? [change.manual] : [], checks: change.checks };
}
function webInstallStep(io, root, manager, web) {
  const command = installCommand2(manager);
  const preview = workerPreview(io, root, web);
  return {
    id: "web-install",
    command,
    preview: preview ? [preview] : [],
    async run() {
      io.out(`      Running: ${command}
`);
      const code = await start(io, root, manager);
      if (code !== 0) {
        const message = `[espresso-notify] The install did not finish${code instanceof Error ? ` (${code.message})` : ` (exit code ${code})`}. Run it yourself from the app folder, then run the wizard again:
  ${command}`;
        io.err(`${message}
`);
        return { stop: message, late: [], manual: [], checks: [] };
      }
      const outcome = workerOutcome(io, root, web);
      if (outcome.stop !== void 0) io.err(`${outcome.stop}
`);
      return outcome;
    }
  };
}

// src/web/undo.ts
var SCOPE = SW_SCOPE.split("/").filter(Boolean);
var webUndoHandler = {
  name: "web",
  async collect() {
    return [];
  },
  async cleanup(io, root, done) {
    const removed = [];
    for (const folder of done.folders) {
      const parts = folder.split(/[\\/]/);
      if (parts.length <= SCOPE.length || parts.slice(-SCOPE.length).join("/") !== SCOPE.join("/")) continue;
      const parent = parts.slice(0, -1);
      try {
        io.fs.rmdirSync(io.path.join(root, ...parent));
        removed.push(parent.join("/"));
      } catch {
      }
    }
    return removed;
  }
};
registerUndoHandler(webUndoHandler);

// src/web/index.ts
function strategyOf(web) {
  if (!web.hasBundler) return "page";
  switch (web.framework) {
    case "other":
      return "snippet";
    case "next":
    case "nuxt":
    case "sveltekit":
    case "angular":
    case "cra":
    case "vite":
    case "vue-cli":
    case "solidstart":
    case "remix":
    case "react-router":
    case "astro":
    case "plain":
      return "files";
    default:
      return exhaustive(web.framework);
  }
}
var itemOf = (id, plan) => ({
  id,
  file: plan.file,
  label: plan.rel,
  create: plan.create,
  result: plan.result,
  done: `${plan.create ? "Created" : "Changed"} ${plan.rel}.`,
  would: `Would ${plan.create ? "create" : "change"}: ${plan.rel}`
});
var fromCreated = (id, plan) => itemOf(id, plan);
function snippetStep(web, key, language) {
  const where = web.framework === "plain" ? "This page has no bundler, so the package cannot be imported from a script tag. Add a bundler (for example Vite), then import this module once where your app starts" : web.label === "Gatsby" ? "The wizard does not edit the code of Gatsby. Put this in a module and import it from gatsby-browser.js, which Gatsby runs only in the browser when the site starts" : `The wizard does not edit the code of ${web.label}. Put this in a module and import it once where your app starts in the browser`;
  return { id: "web-client", label: "client module", line: `${where}:

${clientBody(key, language).trimEnd().split("\n").map((l) => `    ${l}`).join("\n")}

  and call it from a click: ${buttonSnippet(web)}` };
}
async function planWeb(ctx) {
  const { io, options, detection, key, probe, givenKey } = ctx;
  const web = detection.web;
  const root = detection.root;
  const language = detection.language;
  const say = (text) => {
    if (!probe) io.out(text);
  };
  const plan = { items: [], manual: [], installs: [], checks: [], notes: [] };
  const strategy = strategyOf(web);
  const deps = allDependencies(detection.pkg);
  const bringsPackage = strategy !== "page" && web.hasPackageJson;
  const found = readPackageWorker(io, root);
  if (bringsPackage && (deps[PACKAGE_NAME] === void 0 || !found.ok && found.reason === "not-installed")) {
    plan.installs.push(webInstallStep(io, root, detection.packageManager, web));
  } else if (found.ok || bringsPackage) {
    const outcome = workerOutcome(io, root, web);
    if (outcome.stop !== void 0) {
      plan.manual.push({ id: WORKER_STEP_ID, label: "service worker", line: outcome.stop.replace(/^\[espresso-notify\] /, "") });
    } else {
      plan.items.push(...outcome.late);
      plan.manual.push(...outcome.manual);
      plan.checks.push(...outcome.checks);
    }
  } else {
    plan.manual.push({ id: WORKER_STEP_ID, label: "service worker", line: workerByHand(web) });
  }
  if (web.sdkImported) {
    say(`      The entry point already imports ${PACKAGE_NAME}; the wizard left the code as it is.
`);
  } else if (options.skipCode) {
    say("      Put this module where your app starts in the browser. The key is public and is not saved anywhere else:\n\n");
    say(`${clientBody(key, language).trimEnd().split("\n").map((l) => `        ${l}`).join("\n")}

`);
  } else if (strategy === "files") {
    planFiles(io, root, web, detection, { key, language, probe, givenKey }, plan);
  } else {
    plan.manual.push(snippetStep(web, key, language));
  }
  const exchange = ctx.exchange;
  if (!probe && exchange && exchange.result.source !== "dry-run") {
    const added = exchange.result.source === "browser" ? exchange.result.originsAdded : void 0;
    if (added && added.length > 0) say(`      Allowed web origins recorded in the dashboard: ${added.join(", ")}
`);
    const left = originsLeft(exchange.offered, added);
    if (added !== void 0 && left.length > 0 && added.length > 0) say(`      Not recorded (you did not allow them): ${left.join(", ")}
`);
    const step = originsStep(exchange.offered, added);
    if (step) plan.manual.push(step);
  }
  return plan;
}
function planFiles(io, root, web, detection, input, plan) {
  const { key, language, probe, givenKey } = input;
  const client = planClientFile(io, root, { language, key, probe, givenKey });
  if (client.differs) plan.notes.push(differentKeyNote(client.rel));
  plan.items.push(itemOf("web-client", client));
  const folder = io.path.dirname(client.moduleFile);
  if (web.framework === "nuxt") {
    plan.items.push(fromCreated("web-plugin", planNuxtPlugin(io, root, client.moduleFile, language)));
    return;
  }
  if (web.framework === "next" && web.router === "app") {
    const component = planNextComponent(io, root, folder, language);
    plan.items.push(fromCreated("web-component-file", component));
    const layout = planNextLayout(io, root, web.entry, component.file);
    plan.items.push({ id: "web-layout", file: layout.file ?? io.path.join(root, layout.rel), label: layout.rel, result: layout.result, done: `Changed ${layout.rel}.`, would: `Would change: ${layout.rel}` });
    return;
  }
  if (web.framework === "astro") {
    const layout = planAstro(io, root, web, client.moduleFile);
    plan.items.push(entryItem(root, io, layout));
    return;
  }
  if (web.framework === "remix" || web.framework === "react-router") {
    const entry = planReactEntry(io, root, web, client.moduleFile, language);
    plan.items.push(entryItem(root, io, entry));
    if (entry.create && entry.result.kind === "edit") plan.notes.push(createdEntryNote(entry, web.label));
    return;
  }
  if (editsEntry(web) || web.framework === "sveltekit" || web.framework === "next") {
    const entry = planEntry(io, root, web, client.moduleFile, language);
    plan.items.push({ id: "web-entry", file: entry.file ?? io.path.join(root, entry.rel), label: entry.rel, create: entry.create, result: entry.result, done: `${entry.create ? "Created" : "Changed"} ${entry.rel}.`, would: `Would ${entry.create ? "create" : "change"}: ${entry.rel}` });
  }
}
var createdEntryNote = (entry, label) => `Created ${entry.rel}, the browser entry of ${label}, because the app had none. It holds the default of ${label} and the client import; \`--undo\` deletes it.`;
var entryItem = (root, io, entry) => ({
  id: "web-entry",
  file: entry.file ?? io.path.join(root, entry.rel),
  label: entry.rel,
  create: entry.create,
  result: entry.result,
  done: `${entry.create ? "Created" : "Changed"} ${entry.rel}.`,
  would: `Would ${entry.create ? "create" : "change"}: ${entry.rel}`
});
function workerByHand(web) {
  const folder = web.publicDir ?? web.publicManual?.path.replace(/\/push\/espressonotify\/.*$/, "") ?? "public";
  return `Copy the service worker into the folder your server serves at the root: run \`npx ${PACKAGE_NAME} public ${folder === "" ? "." : folder}\`. It must answer at /push/espressonotify/espresso-notify-sw.js.`;
}
var detectedWeb = (detection) => detection.web ? detectedMessage(detection.web) : "Detected a web app.";
async function beginWeb(io, options, detection) {
  const web = detection.web;
  const suggested = await suggestOrigins(io, { origins: options.origins, yes: options.yes || options.dryRun }, web);
  if (!suggested.ok) return suggested;
  if (options.dryRun) io.out(`${dryRunLine(suggested.origins)}
`);
  return { ok: true, origins: suggested.origins };
}
var webIntegration = {
  name: "web",
  kind: "web",
  detected: detectedWeb,
  plan: planWeb,
  inspect: inspectWeb,
  begin: async (io, options, detection) => {
    const begun = await beginWeb(io, options, detection);
    return begun.ok ? { ok: true, login: { web: { origins: begun.origins } }, offered: begun.origins } : begun;
  }
};

// src/integrations/index.ts
var expo = { name: "expo", kind: "expo", detected: "Detected an Expo app.", plan: planExpo, inspect: inspectExpo };
var reactNative = { name: "react-native", kind: "bare", detected: "Detected a React Native app (without Expo).", plan: planBare, inspect: inspectBare };
var INTEGRATIONS = [expo, reactNative, webIntegration];
var RESERVED_INTEGRATIONS = ["flutter", "ios", "android"];
function chooseIntegration(options) {
  const name = options.integration;
  if (name === void 0) return { ok: true, integration: null };
  const found = INTEGRATIONS.find((integration) => integration.name === name);
  if (found) return { ok: true, integration: found };
  if (RESERVED_INTEGRATIONS.includes(name)) {
    return { ok: false, code: 1, message: `The "${name}" setup does not exist yet. Today the wizard sets up: ${INTEGRATIONS.map((i) => i.name).join(", ")}.` };
  }
  return { ok: false, code: 1, message: `"${name}" is not a platform the wizard knows. Use \`-i ${INTEGRATIONS.map((i) => i.name).join("` or `-i ")}\`, or leave -i out to detect it.` };
}
var integrationOfKind = (kind) => INTEGRATIONS.find((integration) => integration.kind === kind) ?? expo;

// src/run.ts
var compareVersions = (a, b) => {
  const left = a.split(".").map((n) => parseInt(n, 10) || 0);
  const right = b.split(".").map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < 3; i += 1) if ((left[i] ?? 0) !== (right[i] ?? 0)) return (left[i] ?? 0) - (right[i] ?? 0);
  return 0;
};
function givenKeyOf(io, options) {
  const fromEnv = io.env.ESPRESSO_PUBLIC_KEY?.trim();
  const given = fromEnv ? fromEnv : options.key;
  return given !== void 0 && keyProblem(given) === null ? given : void 0;
}
var relative2 = (io, root, file) => io.path.relative(root, file).split(io.path.sep).join("/") || file;
function readOriginal(io, item) {
  if (item.create) return Buffer.alloc(0);
  return io.fs.readFileSync(item.file);
}
async function run(argv, terminal, deps = {}) {
  const io = { ...terminal, out: (text) => terminal.out(safeTerminal(text)), err: (text) => terminal.err(safeTerminal(text)) };
  const options = parseArgs(argv);
  if (options.help) {
    io.out(HELP_TEXT(WIZARD_VERSION));
    return 0;
  }
  if (options.version) {
    io.out(`${WIZARD_VERSION}
`);
    return 0;
  }
  if (options.error) {
    io.err(`${options.error}

`);
    io.err(HELP_TEXT(WIZARD_VERSION));
    return 1;
  }
  const node = deps.nodeVersion ?? process.versions.node;
  if (compareVersions(node, NODE_FLOOR) < 0) {
    io.err(`[espresso-notify] This wizard needs Node ${NODE_FLOOR} or newer; you have ${node}.
`);
    return 1;
  }
  const endpoints = resolveEndpoints(io, options, deps.endpoints ?? ENDPOINTS);
  if (!endpoints) return 1;
  if (options.undo) {
    return undo(io, { yes: options.yes, dryRun: options.dryRun, app: options.app, pm: options.pm });
  }
  const choice = chooseIntegration(options);
  if (!choice.ok) {
    io.err(`[espresso-notify] ${choice.message}
`);
    return choice.code;
  }
  const detected = await detectProject(io, options, choice.integration ? { kind: choice.integration.kind, label: `-i ${choice.integration.name}` } : void 0);
  if (!detected.ok) return detected.code;
  const { detection } = detected;
  const integration = choice.integration ?? integrationOfKind(detection.kind);
  io.out(`${choice.integration ? `Setting up: ${integration.name}.` : typeof integration.detected === "function" ? integration.detected(detection) : integration.detected}
`);
  const planner = deps.planner ?? integration.plan;
  if (!options.dryRun) {
    const probe = await planner({ io, options, detection, key: PLACEHOLDER_KEY, probe: true, givenKey: givenKeyOf(io, options) });
    if (!probe.items.some((item) => item.result.kind === "edit") && (probe.installs ?? []).length === 0 && !probe.pending) return close(io, integration.inspect(io, detection.root), detection.kind, stepsOf(io, detection, probe, /* @__PURE__ */ new Map(), /* @__PURE__ */ new Map()), probe.notes ?? [], probe.checks ?? []);
  }
  const checked = await preflight(io, options, detection);
  if (!checked.ok) return checked.code;
  const state = { session: null };
  try {
    return await work(io, options, endpoints, detection, deps, planner, state, integration);
  } finally {
    checked.release();
  }
}
async function work(io, options, endpoints, detection, deps, planner, state, integration) {
  const ask = canAsk(io, options);
  const login = deps.login ?? ((i, o, e, s, c) => obtainKey(i, o, e, s, c));
  const interrupt = watchInterrupt(io, state);
  try {
    const begun = integration.begin ? await Promise.race([integration.begin(io, options, detection), interrupt.first]) : { ok: true };
    if (begun === "interrupted") {
      reportInterrupted(io, []);
      return 1;
    }
    if (!begun.ok) return begun.code;
    const waiting = await Promise.race([login(io, options, endpoints, state, begun.login), interrupt.first]);
    if (waiting === "interrupted") {
      await cancelSession(io, state, deps.cancelDeadlineMs ?? CANCEL_DEADLINE_MS);
      reportInterrupted(io, []);
      return 1;
    }
    if (!waiting.ok) return interrupt.requested ? 1 : waiting.code;
    const target = await Promise.race([confirmTarget(io, options, endpoints, waiting.result, ask), interrupt.first]);
    if (target === "interrupted") {
      reportInterrupted(io, []);
      return 1;
    }
    if (!target.ok) return target.code;
    const plan = await planner({ io, options, detection, key: waiting.result.key, probe: false, ...begun.offered ? { exchange: { offered: begun.offered, result: waiting.result } } : {} });
    return await execute(io, options, detection, integration, plan, ask, waiting.result, interrupt, [...plan.notes ?? [], ...waiting.result.billing === "past_due" ? billingWarning(endpoints) : []]);
  } finally {
    interrupt.stop();
  }
}
function watchInterrupt(io, state) {
  let requested = false;
  let resolveFirst = () => void 0;
  const first = new Promise((resolve) => {
    resolveFirst = resolve;
  });
  const stop2 = io.onInterrupt(() => {
    if (requested) return;
    requested = true;
    state.interrupted = true;
    resolveFirst("interrupted");
  });
  return {
    get requested() {
      return requested;
    },
    first,
    stop: stop2
  };
}
function reportInterrupted(io, written) {
  io.out("\nInterrupted.\n");
  io.out(written.length > 0 ? `Changed: ${written.join(", ")}
` : "No file was changed.\n");
  io.out("Run the wizard with `--undo` to take back what it inserted.\n");
}
function stepsOf(io, detection, plan, done, why) {
  const steps = [];
  const manualGroups = /* @__PURE__ */ new Set();
  for (const item of plan.items) if (item.result.kind === "manual" && item.group) manualGroups.add(item.group);
  for (const item of plan.items) {
    const label = item.label ?? relative2(io, detection.root, item.file);
    const outcome = done.get(item.id);
    if (item.result.kind === "manual") {
      steps.push({ id: item.id, label, status: "manual", line: item.result.why });
    } else if (item.result.kind === "already") {
      steps.push({ id: item.id, label, status: "already" });
    } else if (outcome === "done") {
      steps.push({ id: item.id, label, status: "done" });
    } else if (outcome === "failed") {
      steps.push({ id: item.id, label, status: "failed", line: why.get(item.id) });
    } else if (item.group && manualGroups.has(item.group)) {
      steps.push({ id: item.id, label, status: "manual", line: "Left alone because another change in its group could not be made." });
    } else {
      steps.push({ id: item.id, label, status: "manual", line: why.get(item.id) ?? "You chose not to apply this change." });
    }
  }
  for (const step of plan.manual) steps.push({ id: step.id, label: step.label, status: "manual", line: step.line });
  return steps;
}
function close(io, facts, kind, steps, notes = [], checks = [], panel, webPush) {
  const { lines, code } = closing({ kind, steps, checks, facts, panel, webPush });
  for (const line2 of lines) io.out(`${line2}
`);
  for (const line2 of notes) io.out(`${line2}
`);
  return code;
}
async function execute(io, options, detection, integration, plan, ask, key, interrupt, notes) {
  const installs = plan.installs ?? [];
  const previews = installs.flatMap((install) => install.preview);
  const shown2 = [...plan.items, ...previews];
  const manualGroups = /* @__PURE__ */ new Set();
  for (const item of shown2) if (item.result.kind === "manual" && item.group) manualGroups.add(item.group);
  const prepared = [];
  const failed = /* @__PURE__ */ new Map();
  const outcomes = /* @__PURE__ */ new Map();
  const prepare = (item) => {
    try {
      const real2 = assertWithin(io, detection.root, item.file);
      const original = readOriginal(io, item);
      return { item, rel: item.label ?? relative2(io, detection.root, item.file), real: real2, original, splices: item.result.kind === "edit" ? item.result.splices : [] };
    } catch (error) {
      outcomes.set(item.id, "failed");
      failed.set(item.id, error instanceof WriteError ? error.message : `Could not read the file (${error.code ?? error.message}).`);
      return null;
    }
  };
  const show = (entry) => {
    const elsewhere = entry.real !== io.path.resolve(entry.item.file) ? ` [real path: ${entry.real}]` : "";
    io.out(`
${entry.item.create ? "Create" : "Change"} ${entry.rel}${elsewhere}${entry.item.create ? ` (folder ${relative2(io, detection.root, io.path.dirname(entry.item.file))})` : ""}
`);
    try {
      io.out(`${entry.item.summary ?? diffFromSplices(entry.rel, entry.original, entry.splices)}
`);
    } catch (error) {
      io.err(`[espresso-notify] Could not show the change to ${entry.rel}: ${error.message}
`);
    }
  };
  for (const item of shown2) {
    if (item.result.kind !== "edit") {
      if (item.result.kind === "manual") {
        io.out(`
You do this one by hand: ${item.label ?? relative2(io, detection.root, item.file)}
  ${item.result.why}
`);
        if (item.result.snippet) io.out(`${item.result.snippet.split("\n").map((l) => `    ${l}`).join("\n")}
`);
      }
      continue;
    }
    if (item.group && manualGroups.has(item.group)) continue;
    const entry = prepare(item);
    if (entry) prepared.push(entry);
  }
  if (key.source === "dry-run" || options.dryRun) io.out("\nDry run: nothing is written.\n");
  for (const install of installs) io.out(`
${options.dryRun ? "Would run" : "Will run"}: ${install.command}
`);
  for (const entry of prepared) show(entry);
  if (options.dryRun) {
    for (const entry of prepared) {
      outcomes.set(entry.item.id, "done");
      if (entry.item.would) io.out(`${entry.item.would}
`);
    }
    return close(io, integration.inspect(io, detection.root), detection.kind, stepsOf(io, detection, { items: shown2, manual: plan.manual }, outcomes, failed), notes, plan.checks ?? [], key.credentials, key.webPush);
  }
  const writable = prepared.filter((entry) => !previews.includes(entry.item));
  let each = false;
  if ((writable.length > 0 || installs.length > 0) && ask) {
    const what = installs.length > 0 ? `Run ${installs.map((install) => install.command).join(" and ")} and write ${writable.length === 1 ? "this change" : `these ${writable.length} changes`}` : `Write ${writable.length === 1 ? "this change" : `these ${writable.length} changes`}`;
    const asked = await Promise.race([io.ask(`
${what}? [Y = all, n = cancel, e = ask for each file] `), interrupt.first]);
    if (asked === "interrupted") {
      reportInterrupted(io, []);
      return 1;
    }
    const answer = asked.trim().toLowerCase();
    if (answer === "n" || answer === "no") {
      io.err("[espresso-notify] Cancelled. Nothing was changed.\n");
      return 1;
    }
    each = answer === "e" || answer === "each";
  }
  const late = [];
  const more = [];
  const checks = [...plan.checks ?? []];
  for (const install of installs) {
    if (interrupt.requested) break;
    const outcome = await install.run();
    if (outcome.stop !== void 0) return 2;
    late.push(...outcome.late);
    more.push(...outcome.manual);
    checks.push(...outcome.checks);
  }
  if (plan.finish && !interrupt.requested) {
    const outcome = await plan.finish();
    if (outcome.stop !== void 0) return 2;
    late.push(...outcome.late);
    more.push(...outcome.manual);
    checks.push(...outcome.checks);
  }
  const toWrite = [...writable];
  for (const item of late) {
    if (item.result.kind !== "edit") continue;
    const entry = prepare(item);
    if (entry) {
      show(entry);
      toWrite.push(entry);
    }
  }
  const written = [];
  let applyAll = !each;
  for (const entry of toWrite) {
    if (interrupt.requested) break;
    if (!applyAll) {
      const answer = await Promise.race([io.confirm(`Write ${entry.rel}?`, { defaultYes: true, allowAll: true }), interrupt.first]);
      if (answer === "interrupted") break;
      if (answer === "no") {
        outcomes.set(entry.item.id, "declined");
        continue;
      }
      if (answer === "all") applyAll = true;
    }
    try {
      const bytes = applySplices(entry.original, entry.splices);
      if (entry.item.create) {
        assertWithin(io, detection.root, entry.item.file);
        io.fs.mkdirSync?.(io.path.dirname(entry.item.file), { recursive: true });
      }
      await writeFileAtomic(io, entry.item.file, bytes, { root: detection.root });
      outcomes.set(entry.item.id, "done");
      written.push(entry.rel);
      if (entry.item.done) io.out(`${entry.item.done}
`);
    } catch (error) {
      outcomes.set(entry.item.id, "failed");
      failed.set(entry.item.id, error instanceof WriteError || error instanceof SpliceError ? error.message : `Could not write the file (${error.message}).`);
      io.err(`[espresso-notify] ${failed.get(entry.item.id)}
`);
    }
  }
  if (interrupt.requested) {
    reportInterrupted(io, written);
    return 1;
  }
  if (plan.after) {
    const outcome = await plan.after();
    if (outcome.stop !== void 0) return 2;
    more.push(...outcome.manual);
    checks.push(...outcome.checks);
  }
  return close(io, integration.inspect(io, detection.root), detection.kind, stepsOf(io, detection, { items: [...plan.items, ...late], manual: [...plan.manual, ...more] }, outcomes, failed), notes, checks, key.credentials, key.webPush);
}

// src/cli.ts
var HELP = HELP_TEXT(WIZARD_VERSION);
function main(argv, io, endpoints, deps = {}) {
  return run(argv, io, { ...deps, endpoints });
}

// src/index.ts
var flushed = (stream) => new Promise((resolve) => stream.write("", () => resolve()));
async function leave(code) {
  await Promise.all([flushed(process.stdout), flushed(process.stderr)]);
  process.exit(code);
}
main(process.argv.slice(2), nodeIo(), ENDPOINTS).then(
  (code) => leave(code),
  (error) => {
    process.stderr.write(`[espresso-notify] The wizard stopped: ${error instanceof Error ? error.message : String(error)}
`);
    return leave(2);
  }
);

/*!
 * Third-party notice: @babel/parser
 *
 * Copyright (C) 2012-2014 by various contributors (see AUTHORS)
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in
 * all copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
 * THE SOFTWARE.
 */
